import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types.js";
import { AppModule } from "../src/app.module.js";
import { DEMO_PASSWORD_DEFAULT } from "../src/demo/catalog.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { configureApp } from "../src/setup.js";

export const PASSWORD = process.env.SEED_PASSWORD || DEMO_PASSWORD_DEFAULT;

/** La misma app que en producción, contra la base de tests. */
export async function createTestApp() {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app: INestApplication<App> = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

export type Rol = "admin" | "gerencia" | "compras" | "ventas" | "bodega";

/** Cliente HTTP con la sesión de un usuario demo de cada rol. */
export async function login(app: INestApplication<App>, rol: Rol) {
  const res = await request(app.getHttpServer())
    .post("/auth/login")
    .send({ email: `${rol}@telarindigo.pe`, password: PASSWORD })
    .expect(200);
  const token = (res.body as { accessToken: string }).accessToken;
  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const server = app.getHttpServer();
  return {
    get: (url: string) => auth(request(server).get(url)),
    post: (url: string, body?: object) =>
      auth(request(server).post(url)).send(body),
    put: (url: string, body?: object) =>
      auth(request(server).put(url)).send(body),
    patch: (url: string, body?: object) =>
      auth(request(server).patch(url)).send(body),
    delete: (url: string) => auth(request(server).delete(url)),
  };
}
export type Api = Awaited<ReturnType<typeof login>>;

export const bodyOf = <T>(res: { body: unknown }) => res.body as T;

let seq = 0;

/**
 * Crea una referencia nueva de prueba con sus variantes y precios en la
 * lista Mayorista: 1 → S/ 50, 12 → S/ 45. Así cada test parte de un stock
 * conocido, sin depender de los datos de ejemplo.
 */
export async function newProduct(
  admin: Api,
  opts: { sizes?: string[]; colors?: string[] } = {},
) {
  const categories = bodyOf<{ id: string }[]>(
    await admin.get("/categories").expect(200),
  );
  const reference = `TS-${Date.now().toString(36).toUpperCase().slice(-5)}${seq++}`;
  const product = bodyOf<{
    id: string;
    variants: { id: string; sku: string; size: string; color: string }[];
  }>(
    await admin
      .post("/products", {
        reference,
        name: `Prenda de prueba ${reference}`,
        categoryId: categories[0].id,
        sizes: opts.sizes ?? ["M"],
        colors: opts.colors ?? ["Negro"],
        minStock: 0,
      })
      .expect(201),
  );
  const lists = bodyOf<{ id: string; name: string }[]>(
    await admin.get("/price-lists").expect(200),
  );
  const mayorista = lists.find((l) => l.name === "Mayorista")!;
  await admin
    .put(`/products/${product.id}/prices`, {
      priceListId: mayorista.id,
      tiers: [
        { minQty: 1, price: 5000 },
        { minQty: 12, price: 4500 },
      ],
    })
    .expect(200);
  return { ...product, reference, mayoristaId: mayorista.id };
}

export async function warehouses(api: Api) {
  const ws = bodyOf<{ id: string; code: string }[]>(
    await api.get("/warehouses").expect(200),
  );
  return {
    CEN: ws.find((w) => w.code === "CEN")!.id,
    GAM: ws.find((w) => w.code === "GAM")!.id,
  };
}

/** Un cliente nuevo con la lista Mayorista y sin descuento. */
export async function newCustomer(
  admin: Api,
  priceListId: string,
  discount = 0,
) {
  const document = String(
    10_000_000_000 + Math.floor(Math.random() * 9_000_000_000),
  ).slice(0, 11);
  return bodyOf<{ id: string }>(
    await admin
      .post("/customers", {
        name: `Cliente de prueba ${document}`,
        document,
        city: "Lima",
        priceListId,
        discount,
      })
      .expect(201),
  );
}

/** Pone stock con una entrada manual de bodega. */
export async function putStock(
  api: Api,
  warehouseId: string,
  variantId: string,
  quantity: number,
) {
  await api
    .post("/inventory/operations", {
      type: "ENTRY",
      warehouseId,
      note: "Stock para el test",
      items: [{ variantId, quantity }],
    })
    .expect(201);
}

export async function stockRow(
  prisma: PrismaService,
  variantId: string,
  warehouseId: string,
) {
  return prisma.stock.findUnique({
    where: { variantId_warehouseId: { variantId, warehouseId } },
  });
}
