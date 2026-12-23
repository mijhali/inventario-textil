import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import type { App } from "supertest/types.js";
import type { PrismaService } from "../src/prisma/prisma.service.js";
import {
  type Api,
  bodyOf,
  createTestApp,
  login,
  newCustomer,
  newProduct,
  PASSWORD,
  putStock,
  stockRow,
  warehouses,
} from "./helpers.js";

interface Compra {
  id: string;
  status: string;
  items: { variantId: string; landedCost: number | null }[];
}
interface Pedido {
  id: string;
  status: string;
  subtotal: number;
  discount: number;
  total: number;
  costTotal: number | null;
  items: { variantId: string; unitPrice: number; unitCost: number | null }[];
}

describe("Flujos del negocio (e2e)", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let admin: Api;
  let compras: Api;
  let ventas: Api;
  let bodega: Api;
  let gerencia: Api;
  let W: { CEN: string; GAM: string };
  let supplierId: string;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    [admin, compras, ventas, bodega, gerencia] = await Promise.all(
      (["admin", "compras", "ventas", "bodega", "gerencia"] as const).map((r) =>
        login(app, r),
      ),
    );
    W = await warehouses(admin);
    supplierId = bodyOf<{ id: string }[]>(
      await compras.get("/suppliers").expect(200),
    )[0].id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe("compras y costo promedio ponderado", () => {
    it("reparte el flete y recalcula el costo con cada recepción", async () => {
      const p = await newProduct(admin, { sizes: ["30", "32"] });
      const [v30, v32] = p.variants;

      // Compra 1: 10 de la 30 a S/ 30 y 10 de la 32 a S/ 10, con S/ 40 de flete.
      // Las líneas valen S/ 300 y S/ 100: el flete se reparte 30 / 10.
      const c1 = bodyOf<Compra>(
        await compras
          .post("/purchases", {
            supplierId,
            warehouseId: W.CEN,
            items: [
              { variantId: v30.id, quantity: 10, unitCost: 3000 },
              { variantId: v32.id, quantity: 10, unitCost: 1000 },
            ],
            expenses: [{ concept: "Flete", amount: 4000 }],
          })
          .expect(201),
      );
      expect(c1.status).toBe("ORDERED");
      expect(await stockRow(prisma, v30.id, W.CEN)).toBeNull();

      // La recibe bodega.
      const r1 = bodyOf<Compra>(
        await bodega.post(`/purchases/${c1.id}/receive`).expect(200),
      );
      expect(r1.status).toBe("RECEIVED");
      expect(r1.items.find((i) => i.variantId === v30.id)!.landedCost).toBe(
        3300,
      );
      expect(r1.items.find((i) => i.variantId === v32.id)!.landedCost).toBe(
        1100,
      );
      expect(await stockRow(prisma, v30.id, W.CEN)).toMatchObject({
        onHand: 10,
        reserved: 0,
      });

      // Recibirla otra vez no suma stock.
      await bodega.post(`/purchases/${c1.id}/receive`).expect(409);

      // Compra 2: 30 de la 30 a S/ 34, sin gastos. (10 × 33 + 30 × 34) / 40 = 33.75
      const c2 = bodyOf<Compra>(
        await compras
          .post("/purchases", {
            supplierId,
            warehouseId: W.GAM,
            items: [{ variantId: v30.id, quantity: 30, unitCost: 3400 }],
          })
          .expect(201),
      );
      await compras.post(`/purchases/${c2.id}/receive`).expect(200);
      const variante = await prisma.variant.findUniqueOrThrow({
        where: { id: v30.id },
      });
      expect(Number(variante.avgCost)).toBe(3375);
      expect(await stockRow(prisma, v30.id, W.GAM)).toMatchObject({
        onHand: 30,
      });

      const movimientos = await prisma.stockMovement.findMany({
        where: { variantId: v30.id },
        orderBy: { createdAt: "asc" },
      });
      expect(
        movimientos.map((m) => [m.type, m.quantity, m.balanceAfter]),
      ).toEqual([
        ["PURCHASE", 10, 10],
        ["PURCHASE", 30, 30],
      ]);
    });

    it("una compra anulada no se puede recibir", async () => {
      const p = await newProduct(admin);
      const c = bodyOf<Compra>(
        await compras
          .post("/purchases", {
            supplierId,
            warehouseId: W.CEN,
            items: [
              { variantId: p.variants[0].id, quantity: 5, unitCost: 2000 },
            ],
          })
          .expect(201),
      );
      await compras.post(`/purchases/${c.id}/cancel`).expect(200);
      await bodega.post(`/purchases/${c.id}/receive`).expect(409);
    });
  });

  describe("pedidos: precio por volumen, descuento, despacho y anulación", () => {
    it("precio por volumen sumando tallas y colores de la misma referencia", async () => {
      const p = await newProduct(admin, {
        sizes: ["S", "M", "L"],
        colors: ["Negro", "Blanco"],
      });
      for (const v of p.variants) await putStock(bodega, W.CEN, v.id, 10);
      const cliente = await newCustomer(admin, p.mayoristaId, 5);

      // 6 variantes × 2 = 12 prendas de la misma referencia: tramo de 12 (S/ 45).
      const order = bodyOf<Pedido>(
        await ventas
          .post("/orders", {
            customerId: cliente.id,
            warehouseId: W.CEN,
            items: p.variants.map((v) => ({ variantId: v.id, quantity: 2 })),
          })
          .expect(201),
      );
      expect(order.items.every((i) => i.unitPrice === 4500)).toBe(true);
      expect(order.subtotal).toBe(12 * 4500);
      expect(order.discount).toBe(2700); // 5 % del cliente
      expect(order.total).toBe(54000 - 2700);
      expect(await stockRow(prisma, p.variants[0].id, W.CEN)).toMatchObject({
        onHand: 10,
        reserved: 2,
      });

      // Con 11 prendas no alcanza el tramo.
      const quote = bodyOf<{ lines: { unitPrice: number }[] }>(
        await ventas
          .post("/orders/quote", {
            customerId: cliente.id,
            warehouseId: W.CEN,
            items: [{ variantId: p.variants[0].id, quantity: 11 }],
          })
          .expect(200),
      );
      expect(quote.lines[0].unitPrice).toBe(5000);
    });

    it("al despachar baja el stock y guarda el costo; al anular libera lo comprometido", async () => {
      const p = await newProduct(admin);
      const v = p.variants[0];
      const compra = bodyOf<Compra>(
        await compras
          .post("/purchases", {
            supplierId,
            warehouseId: W.CEN,
            items: [{ variantId: v.id, quantity: 20, unitCost: 2500 }],
          })
          .expect(201),
      );
      await bodega.post(`/purchases/${compra.id}/receive`).expect(200);
      const cliente = await newCustomer(admin, p.mayoristaId);

      const o1 = bodyOf<Pedido>(
        await ventas
          .post("/orders", {
            customerId: cliente.id,
            warehouseId: W.CEN,
            items: [{ variantId: v.id, quantity: 8 }],
          })
          .expect(201),
      );
      const o2 = bodyOf<Pedido>(
        await ventas
          .post("/orders", {
            customerId: cliente.id,
            warehouseId: W.CEN,
            items: [{ variantId: v.id, quantity: 5 }],
          })
          .expect(201),
      );
      expect(await stockRow(prisma, v.id, W.CEN)).toMatchObject({
        onHand: 20,
        reserved: 13,
      });

      const despachado = bodyOf<Pedido>(
        await bodega.post(`/orders/${o1.id}/dispatch`).expect(200),
      );
      expect(despachado.status).toBe("DISPATCHED");
      expect(despachado.items[0].unitCost).toBe(2500);
      expect(despachado.costTotal).toBe(8 * 2500);
      expect(await stockRow(prisma, v.id, W.CEN)).toMatchObject({
        onHand: 12,
        reserved: 5,
      });

      await ventas.post(`/orders/${o2.id}/cancel`).expect(200);
      expect(await stockRow(prisma, v.id, W.CEN)).toMatchObject({
        onHand: 12,
        reserved: 0,
      });
      await ventas.post(`/orders/${o2.id}/dispatch`).expect(409);
    });

    it("una referencia sin precio en la lista del cliente no se puede pedir", async () => {
      const p = await newProduct(admin);
      await putStock(bodega, W.CEN, p.variants[0].id, 5);
      const lists = bodyOf<{ id: string; name: string }[]>(
        await admin.get("/price-lists"),
      );
      const tienda = lists.find((l) => l.name === "Tienda")!;
      const cliente = await newCustomer(admin, tienda.id);
      const res = await ventas
        .post("/orders", {
          customerId: cliente.id,
          warehouseId: W.CEN,
          items: [{ variantId: p.variants[0].id, quantity: 1 }],
        })
        .expect(400);
      expect(String((res.body as { message: string }).message)).toContain(
        "no tiene precio",
      );
    });
  });

  describe("inventario: traslados y ajustes", () => {
    it("traslada entre bodegas y deja las dos mitades en el historial", async () => {
      const p = await newProduct(admin);
      const v = p.variants[0];
      await putStock(bodega, W.CEN, v.id, 10);
      await bodega
        .post("/inventory/operations", {
          type: "TRANSFER",
          warehouseId: W.CEN,
          toWarehouseId: W.GAM,
          note: "Reposición de tienda",
          items: [{ variantId: v.id, quantity: 4 }],
        })
        .expect(201);
      expect(await stockRow(prisma, v.id, W.CEN)).toMatchObject({ onHand: 6 });
      expect(await stockRow(prisma, v.id, W.GAM)).toMatchObject({ onHand: 4 });
      const mitades = await prisma.stockMovement.findMany({
        where: {
          variantId: v.id,
          type: { in: ["TRANSFER_OUT", "TRANSFER_IN"] },
        },
      });
      expect(mitades).toHaveLength(2);
      expect(mitades[0].transferId).toBe(mitades[1].transferId);

      // No se traslada más de lo disponible.
      await bodega
        .post("/inventory/operations", {
          type: "TRANSFER",
          warehouseId: W.CEN,
          toWarehouseId: W.GAM,
          note: "Demasiado",
          items: [{ variantId: v.id, quantity: 7 }],
        })
        .expect(409);
    });

    it("el ajuste por conteo no puede dejar menos de lo comprometido", async () => {
      const p = await newProduct(admin);
      const v = p.variants[0];
      await putStock(bodega, W.CEN, v.id, 10);
      const cliente = await newCustomer(admin, p.mayoristaId);
      await ventas
        .post("/orders", {
          customerId: cliente.id,
          warehouseId: W.CEN,
          items: [{ variantId: v.id, quantity: 6 }],
        })
        .expect(201);

      await bodega
        .post("/inventory/operations", {
          type: "ADJUSTMENT",
          warehouseId: W.CEN,
          note: "Conteo físico",
          items: [{ variantId: v.id, quantity: 5 }],
        })
        .expect(409);
      await bodega
        .post("/inventory/operations", {
          type: "ADJUSTMENT",
          warehouseId: W.CEN,
          note: "Conteo físico",
          items: [{ variantId: v.id, quantity: 8 }],
        })
        .expect(201);
      expect(await stockRow(prisma, v.id, W.CEN)).toMatchObject({
        onHand: 8,
        reserved: 6,
      });
      const ajuste = await prisma.stockMovement.findFirstOrThrow({
        where: { variantId: v.id, type: "ADJUSTMENT" },
      });
      expect([ajuste.quantity, ajuste.balanceAfter]).toEqual([-2, 8]);
    });
  });

  describe("permisos por rol y registro de actividad", () => {
    it("cada rol solo hace lo de su módulo", async () => {
      const p = await newProduct(admin);
      const v = p.variants[0];
      const op = {
        type: "ENTRY",
        warehouseId: W.CEN,
        note: "Prueba",
        items: [{ variantId: v.id, quantity: 1 }],
      };

      await ventas.post("/inventory/operations", op).expect(403);
      await gerencia.post("/inventory/operations", op).expect(403);
      await bodega.post("/inventory/operations", op).expect(201);

      const cliente = await newCustomer(admin, p.mayoristaId);
      const pedido = {
        customerId: cliente.id,
        warehouseId: W.CEN,
        items: [{ variantId: v.id, quantity: 1 }],
      };
      await bodega.post("/orders", pedido).expect(403);
      await compras.post("/orders", pedido).expect(403);

      await ventas.get("/reports/valorizado").expect(403);
      await gerencia.get("/reports/valorizado").expect(200);
      await gerencia.get("/admin/activity").expect(200);
      await gerencia.get("/admin/users").expect(403);
      await bodega.get("/admin/activity").expect(403);
    });

    it("el panel de inicio esconde costos y márgenes a quien no ve reportes", async () => {
      const deVentas = bodyOf<{
        stock: { value: number | null };
        month: { margin: number | null };
      }>(await ventas.get("/dashboard").expect(200));
      expect(deVentas.stock.value).toBeNull();
      expect(deVentas.month.margin).toBeNull();
      const deGerencia = bodyOf<{ stock: { value: number | null } }>(
        await gerencia.get("/dashboard").expect(200),
      );
      expect(deGerencia.stock.value).toEqual(expect.any(Number));
    });

    it("Ventas ve el stock y sus pedidos, pero la API no le envía costos ni compras", async () => {
      const p = await newProduct(admin);
      const v = p.variants[0];
      await putStock(bodega, W.CEN, v.id, 3);
      const cliente = await newCustomer(admin, p.mayoristaId);
      const pedido = bodyOf<{ id: string }>(
        await ventas
          .post("/orders", {
            customerId: cliente.id,
            warehouseId: W.CEN,
            items: [{ variantId: v.id, quantity: 1 }],
          })
          .expect(201),
      );
      await ventas.post(`/orders/${pedido.id}/dispatch`).expect(200);

      const detalle = bodyOf<{
        costTotal: number | null;
        items: { unitCost: number | null }[];
      }>(await ventas.get(`/orders/${pedido.id}`).expect(200));
      expect(detalle.costTotal).toBeNull();
      expect(detalle.items[0].unitCost).toBeNull();
      const producto = bodyOf<{ variants: { avgCost: number | null }[] }>(
        await ventas.get(`/products/${p.id}`).expect(200),
      );
      expect(producto.variants[0].avgCost).toBeNull();
      const stock = bodyOf<{
        items: { avgCost: number | null }[];
        totals: { value: number | null; onHand: number };
      }>(
        await ventas.get(`/inventory/stock?buscar=${p.reference}`).expect(200),
      );
      expect(stock.items[0].avgCost).toBeNull();
      expect(stock.totals.value).toBeNull();
      expect(stock.totals.onHand).toBe(2);
      await ventas.get("/purchases").expect(403);

      // Gerencia sí ve el costo que quedó fijo al despachar.
      const deGerencia = bodyOf<{ costTotal: number | null }>(
        await gerencia.get(`/orders/${pedido.id}`).expect(200),
      );
      expect(deGerencia.costTotal).toEqual(expect.any(Number));
    });

    it("un rol recién cambiado vale desde la siguiente petición; un usuario desactivado ya no entra", async () => {
      const roles = bodyOf<{ roles: { id: string; name: string }[] }>(
        await admin.get("/admin/roles").expect(200),
      );
      const ventasRol = roles.roles.find((r) => r.name === "Ventas")!;
      const nuevo = bodyOf<{ id: string }>(
        await admin
          .post("/admin/users", {
            name: "Temporal",
            email: `temporal${Date.now()}@telarindigo.pe`,
            roleId: ventasRol.id,
            password: "clave-temporal-1",
          })
          .expect(201),
      );
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: nuevo.id },
      });
      const entrar = () =>
        request(app.getHttpServer())
          .post("/auth/login")
          .send({ email: user.email, password: "clave-temporal-1" });
      const token = (await entrar().expect(200)).body as {
        accessToken: string;
      };

      await admin
        .patch(`/admin/users/${nuevo.id}`, { active: false })
        .expect(200);
      await request(app.getHttpServer())
        .get("/auth/me")
        .set("Authorization", `Bearer ${token.accessToken}`)
        .expect(401);
      await entrar().expect(401);
    });

    it("el rol Administración no puede perder el permiso de administrar", async () => {
      const { roles } = bodyOf<{
        roles: { id: string; name: string; description: string }[];
      }>(await admin.get("/admin/roles"));
      const adminRol = roles.find((r) => r.name === "Administración")!;
      await admin
        .put(`/admin/roles/${adminRol.id}`, {
          name: adminRol.name,
          description: adminRol.description,
          permissions: {
            PRODUCTS: "EDIT",
            INVENTORY: "EDIT",
            PURCHASES: "EDIT",
            SALES: "EDIT",
            REPORTS: "VIEW",
            ADMIN: "VIEW",
          },
        })
        .expect(409);
    });

    it("cada cambio queda en el registro de actividad", async () => {
      const p = await newProduct(admin);
      const log = bodyOf<{
        items: { summary: string; user: { name: string } }[];
      }>(await admin.get("/admin/activity?porPagina=10").expect(200));
      expect(
        log.items.some(
          (i) =>
            i.summary.includes(p.reference) && i.user.name === "Carmen Vílchez",
        ),
      ).toBe(true);
    });

    it("no entra con una contraseña equivocada", async () => {
      await request(app.getHttpServer())
        .post("/auth/login")
        .send({ email: "admin@telarindigo.pe", password: `${PASSWORD}x` })
        .expect(401);
    });
  });

  describe("reportes", () => {
    it.each(["valorizado", "rotacion", "rentabilidad", "compras", "ventas"])(
      "%s se exporta a Excel",
      async (nombre) => {
        const res = await gerencia
          .get(`/reports/${nombre}/excel`)
          .buffer(true)
          .parse((r, cb) => {
            const chunks: Buffer[] = [];
            r.on("data", (c: Buffer) => chunks.push(c));
            r.on("end", () => cb(null, Buffer.concat(chunks)));
          })
          .expect(200);
        expect(res.headers["content-type"]).toContain("spreadsheetml");
        expect(res.headers["content-disposition"]).toContain(
          `telar-${nombre}-`,
        );
        // Un .xlsx es un ZIP: empieza con "PK".
        expect((res.body as Buffer).subarray(0, 2).toString()).toBe("PK");
      },
    );

    it("el inventario valorizado suma existencia × costo promedio", async () => {
      const r = bodyOf<{
        items: { units: number; value: number }[];
        total: { units: number; value: number };
      }>(await gerencia.get("/reports/valorizado").expect(200));
      expect(r.total.units).toBe(r.items.reduce((s, i) => s + i.units, 0));
      expect(r.total.value).toBe(r.items.reduce((s, i) => s + i.value, 0));
      expect(r.total.value).toBeGreaterThan(0);
    });
  });
});
