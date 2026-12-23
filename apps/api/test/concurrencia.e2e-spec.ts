import type { INestApplication } from "@nestjs/common";
import type { App } from "supertest/types.js";
import type { PrismaService } from "../src/prisma/prisma.service.js";
import {
  type Api,
  createTestApp,
  login,
  newCustomer,
  newProduct,
  putStock,
  stockRow,
  warehouses,
} from "./helpers.js";

// Necesita PostgreSQL de verdad (npm run db:local): varias conexiones a la vez
// y bloqueos de fila. Las peticiones salen todas juntas con Promise.all.
describe("Concurrencia: nunca se vende la misma última prenda (e2e)", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let admin: Api;
  let ventas: Api;
  let bodega: Api;
  let CEN: string;
  let mayorista: string;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    admin = await login(app, "admin");
    ventas = await login(app, "ventas");
    bodega = await login(app, "bodega");
    ({ CEN } = await warehouses(admin));
    const lists = (await admin.get("/price-lists")).body as {
      id: string;
      name: string;
    }[];
    mayorista = lists.find((l) => l.name === "Mayorista")!.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const pedido = (
    api: Api,
    customerId: string,
    variantId: string,
    quantity = 1,
  ) =>
    api.post("/orders", {
      customerId,
      warehouseId: CEN,
      items: [{ variantId, quantity }],
    });

  it("dos pedidos simultáneos por la última prenda: uno se crea y el otro recibe 409", async () => {
    const product = await newProduct(admin);
    const variant = product.variants[0];
    await putStock(bodega, CEN, variant.id, 1);
    const [c1, c2] = await Promise.all([
      newCustomer(admin, mayorista),
      newCustomer(admin, mayorista),
    ]);

    const respuestas = await Promise.all([
      pedido(ventas, c1.id, variant.id),
      pedido(admin, c2.id, variant.id),
    ]);

    const estados = respuestas.map((r) => r.status).sort();
    expect(estados).toEqual([201, 409]);
    const rechazo = respuestas.find((r) => r.status === 409)!;
    expect(rechazo.body).toMatchObject({
      code: "SIN_STOCK",
      variantId: variant.id,
      available: 0,
    });

    expect(await stockRow(prisma, variant.id, CEN)).toMatchObject({
      onHand: 1,
      reserved: 1,
    });
    // Solo existe un pedido con esa prenda, y nada quedó a medias.
    expect(
      await prisma.orderItem.count({ where: { variantId: variant.id } }),
    ).toBe(1);
  });

  it("20 pedidos a la vez por 5 prendas: exactamente 5 se crean", async () => {
    const product = await newProduct(admin);
    const variant = product.variants[0];
    await putStock(bodega, CEN, variant.id, 5);
    const customer = await newCustomer(admin, mayorista);

    const respuestas = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        pedido(i % 2 ? ventas : admin, customer.id, variant.id),
      ),
    );

    expect(respuestas.filter((r) => r.status === 201)).toHaveLength(5);
    expect(respuestas.filter((r) => r.status === 409)).toHaveLength(15);
    expect(await stockRow(prisma, variant.id, CEN)).toMatchObject({
      onHand: 5,
      reserved: 5,
    });
    expect(
      await prisma.order.count({
        where: { items: { some: { variantId: variant.id } } },
      }),
    ).toBe(5);
  });

  it("un pedido con varias prendas es todo o nada aunque compita con otro", async () => {
    // A tiene 1 y B tiene 1. El pedido 1 pide A+B; el 2 pide solo B.
    // Si gana el 2, el 1 no debe quedar con A comprometida.
    const product = await newProduct(admin, { sizes: ["S", "M"] });
    const [a, b] = product.variants;
    await putStock(bodega, CEN, a.id, 1);
    await putStock(bodega, CEN, b.id, 1);
    const customer = await newCustomer(admin, mayorista);

    const [r1, r2] = await Promise.all([
      ventas.post("/orders", {
        customerId: customer.id,
        warehouseId: CEN,
        items: [
          { variantId: a.id, quantity: 1 },
          { variantId: b.id, quantity: 1 },
        ],
      }),
      pedido(admin, customer.id, b.id),
    ]);

    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    const filaA = await stockRow(prisma, a.id, CEN);
    const filaB = await stockRow(prisma, b.id, CEN);
    expect(filaB).toMatchObject({ onHand: 1, reserved: 1 });
    // A solo está comprometida si ganó el pedido 1.
    expect(filaA!.reserved).toBe(r1.status === 201 ? 1 : 0);
  });

  it("una salida de bodega y un pedido a la vez por la última prenda: solo uno pasa", async () => {
    const product = await newProduct(admin);
    const variant = product.variants[0];
    await putStock(bodega, CEN, variant.id, 1);
    const customer = await newCustomer(admin, mayorista);

    const [salida, orden] = await Promise.all([
      bodega.post("/inventory/operations", {
        type: "EXIT",
        warehouseId: CEN,
        note: "Muestra para showroom",
        items: [{ variantId: variant.id, quantity: 1 }],
      }),
      pedido(ventas, customer.id, variant.id),
    ]);

    expect([salida.status, orden.status].sort()).toEqual([201, 409]);
    const fila = (await stockRow(prisma, variant.id, CEN))!;
    expect(fila.onHand - fila.reserved).toBe(0);
    expect(fila.onHand).toBeGreaterThanOrEqual(fila.reserved);
  });

  it("dos despachos simultáneos del mismo pedido: sale una sola vez", async () => {
    const product = await newProduct(admin);
    const variant = product.variants[0];
    await putStock(bodega, CEN, variant.id, 3);
    const customer = await newCustomer(admin, mayorista);
    const order = (await pedido(ventas, customer.id, variant.id, 3).expect(201))
      .body as { id: string };

    const [d1, d2] = await Promise.all([
      bodega.post(`/orders/${order.id}/dispatch`),
      ventas.post(`/orders/${order.id}/dispatch`),
    ]);

    expect([d1.status, d2.status].sort()).toEqual([200, 409]);
    expect(await stockRow(prisma, variant.id, CEN)).toMatchObject({
      onHand: 0,
      reserved: 0,
    });
    expect(
      await prisma.stockMovement.count({ where: { orderId: order.id } }),
    ).toBe(1);
  });
});
