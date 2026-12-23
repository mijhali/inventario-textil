import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import type { App } from "supertest/types.js";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { DemoResetService } from "../src/demo/demo-reset.service.js";
import type { PrismaService } from "../src/prisma/prisma.service.js";
import { type Api, bodyOf, createTestApp, login } from "./helpers.js";

// La demo pública (DEMO_MODE=true): usuarios y roles de prueba protegidos y
// datos que vuelven a los de ejemplo.
describe("demo pública", () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let admin: Api;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    admin = await login(app, "admin");
  });

  afterEach(() => {
    delete process.env.DEMO_MODE;
  });

  afterAll(async () => {
    await app.close();
  });

  const roles = async () =>
    bodyOf<{
      roles: {
        id: string;
        name: string;
        permissions: Record<string, string>;
      }[];
    }>(await admin.get("/admin/roles").expect(200)).roles;

  it("los usuarios y roles de prueba no se pueden cambiar; los nuevos sí", async () => {
    process.env.DEMO_MODE = "true";
    const ventas = await prisma.user.findUniqueOrThrow({
      where: { email: "ventas@telarindigo.pe" },
    });
    await admin
      .patch(`/admin/users/${ventas.id}`, { active: false })
      .expect(403);
    await admin
      .patch(`/admin/users/${ventas.id}`, { password: "otra-clave-123" })
      .expect(403);

    const lista = await roles();
    const rolVentas = lista.find((r) => r.name === "Ventas")!;
    await admin
      .put(`/admin/roles/${rolVentas.id}`, {
        name: "Ventas",
        permissions: { ...rolVentas.permissions, SALES: "NONE" },
      })
      .expect(403);
    await admin.delete(`/admin/roles/${rolVentas.id}`).expect(403);

    // Lo que crea la visita sí se puede cambiar.
    const rol = bodyOf<{ id: string }>(
      await admin
        .post("/admin/roles", {
          name: `Prueba ${Date.now()}`,
          permissions: { ...rolVentas.permissions },
        })
        .expect(201),
    );
    const nuevo = bodyOf<{ id: string }>(
      await admin
        .post("/admin/users", {
          name: "Visita",
          email: `visita${Date.now()}@telarindigo.pe`,
          roleId: rol.id,
          password: "clave-de-prueba-1",
        })
        .expect(201),
    );
    await admin
      .patch(`/admin/users/${nuevo.id}`, { active: false })
      .expect(200);

    // Sin DEMO_MODE, la administración funciona como siempre.
    delete process.env.DEMO_MODE;
    await admin
      .patch(`/admin/users/${ventas.id}`, { name: "Diego Ramos" })
      .expect(200);
  });

  it("al recargar los datos responde 503 y luego todo vuelve a los de ejemplo", async () => {
    process.env.DEMO_MODE = "true";
    const demo = app.get(DemoResetService);
    const server = app.getHttpServer();

    const recarga = demo.reset("test");
    await request(server).get("/products").expect(503);
    await request(server).get("/health").expect(200);
    await recarga;

    // Los usuarios se crearon de nuevo: la sesión anterior ya no sirve.
    await admin.get("/products").expect(401);
    admin = await login(app, "admin");
    const marcas = await prisma.activityLog.count({
      where: { action: "demo.reset" },
    });
    expect(marcas).toBe(1);
    expect(await prisma.user.count()).toBe(5);
    expect(await prisma.order.count()).toBeGreaterThan(50);

    // Al arrancar el mismo día no vuelve a cargar.
    await demo.onApplicationBootstrap();
    expect(
      await prisma.activityLog.count({ where: { action: "demo.reset" } }),
    ).toBe(1);
  }, 90_000);
});
