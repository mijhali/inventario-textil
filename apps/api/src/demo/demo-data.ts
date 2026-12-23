import { ActivityService } from "../activity/activity.service.js";
import { hashPassword } from "../auth/password.js";
import { MODULES } from "../auth/permissions.js";
import { addDays, limaToday } from "../common/period.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { InventoryService } from "../inventory/inventory.service.js";
import { NotEnoughStock } from "../inventory/stock.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import { buildSku, sizeOrder } from "../products/sku.js";
import { PurchasesService } from "../purchases/purchases.service.js";
import { OrdersService } from "../sales/orders.service.js";
import {
  DEMO_CATEGORIES,
  DEMO_CUSTOMERS,
  DEMO_PRICE_LISTS,
  DEMO_PRODUCTS,
  DEMO_ROLES,
  DEMO_SUPPLIERS,
  DEMO_USERS,
  DEMO_WAREHOUSES,
  demoTiers,
} from "./catalog.js";

/** Días de historia que simula el seed. */
const DAYS = 120;

/** Generador pseudoaleatorio con semilla: los datos salen iguales cada vez. */
function random(seed: number) {
  let a = seed;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) =>
      min + Math.floor(next() * (max - min + 1)),
    pick: <T>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)],
    weighted: <T extends { weight: number }>(xs: readonly T[]) => {
      let r = next() * xs.reduce((s, x) => s + x.weight, 0);
      for (const x of xs) if ((r -= x.weight) < 0) return x;
      return xs[xs.length - 1];
    },
    sample: <T>(xs: readonly T[], n: number) =>
      [...xs].sort(() => next() - 0.5).slice(0, n),
  };
}

/** Una hora de oficina en Lima (UTC-5) del día dado. */
function at(day: string, hour: number, minute = 0) {
  return new Date(
    `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00-05:00`,
  );
}

/**
 * Borra todo y carga los datos de ejemplo: roles, usuarios, catálogo,
 * clientes, proveedores y 4 meses de compras, traslados y pedidos. La
 * historia pasa por los mismos servicios que usa la API, así el stock, el
 * costo promedio y el registro de actividad cuadran como en el uso real.
 */
export async function loadDemoData(
  prisma: PrismaClient,
  password: string,
  today = limaToday(),
) {
  const db = prisma as unknown as PrismaService;
  const activity = new ActivityService();
  const purchases = new PurchasesService(db, activity);
  const orders = new OrdersService(db, activity);
  const inventory = new InventoryService(db, activity);
  const rnd = random(20261223);
  const start = addDays(today, -DAYS);

  await prisma.$executeRawUnsafe(`
    TRUNCATE "ActivityLog", "StockMovement", "OrderItem", "Order", "PurchaseExpense",
      "PurchaseItem", "Purchase", "PriceTier", "Customer", "PriceList", "Stock", "Variant",
      "Product", "Category", "Supplier", "User", "RolePermission", "Role", "Warehouse"
    RESTART IDENTITY CASCADE`);

  // ---------- Roles y usuarios ----------
  const roleIds: Record<string, string> = {};
  for (const r of DEMO_ROLES) {
    const role = await prisma.role.create({
      data: {
        name: r.name,
        description: r.description,
        system: r.system ?? false,
        createdAt: at(start, 8),
        permissions: {
          create: MODULES.map((m) => ({
            module: m,
            level: r.permissions[m] ?? "NONE",
          })),
        },
      },
    });
    roleIds[r.key] = role.id;
  }
  const passwordHash = await hashPassword(password);
  const users: Record<string, string> = {};
  for (const u of DEMO_USERS) {
    const user = await prisma.user.create({
      data: {
        name: u.name,
        email: u.email,
        passwordHash,
        roleId: roleIds[u.role],
        createdAt: at(start, 8, 30),
      },
    });
    users[u.role] = user.id;
    if (u.role !== "admin") {
      await activity.log(prisma, users.admin, {
        module: "ADMIN",
        action: "user.create",
        summary: `Creó el usuario ${u.name} (${DEMO_ROLES.find((r) => r.key === u.role)!.name})`,
        entityId: user.id,
        at: at(start, 8, 40),
      });
    }
  }

  // ---------- Bodegas, catálogo y precios ----------
  const warehouses: Record<string, string> = {};
  for (const w of DEMO_WAREHOUSES)
    warehouses[w.code] = (await prisma.warehouse.create({ data: w })).id;

  const categories: Record<string, string> = {};
  for (const name of DEMO_CATEGORIES)
    categories[name] = (await prisma.category.create({ data: { name } })).id;

  const lists: Record<string, string> = {};
  for (const l of DEMO_PRICE_LISTS)
    lists[l.key] = (
      await prisma.priceList.create({
        data: { name: l.name, description: l.description },
      })
    ).id;

  const products: {
    def: (typeof DEMO_PRODUCTS)[number];
    id: string;
    variants: { id: string; size: string; color: string }[];
  }[] = [];
  for (const def of DEMO_PRODUCTS) {
    const p = await prisma.product.create({
      data: {
        reference: def.reference,
        name: def.name,
        description: def.description,
        categoryId: categories[def.category],
        createdAt: at(start, 9),
        variants: {
          create: def.colors.flatMap((color) =>
            def.sizes.map((size) => ({
              size,
              color,
              sizeOrder: sizeOrder(size),
              sku: buildSku(def.reference, color, size),
              minStock: def.minStock,
            })),
          ),
        },
      },
      include: { variants: true },
    });
    const tiers = demoTiers(def.cost);
    for (const [key, ts] of Object.entries(tiers)) {
      await prisma.priceTier.createMany({
        data: ts.map((t) => ({
          priceListId: lists[key],
          productId: p.id,
          minQty: t.minQty,
          price: Math.round(t.price * 100),
        })),
      });
    }
    products.push({ def, id: p.id, variants: p.variants });
    await activity.log(prisma, users.compras, {
      module: "PRODUCTS",
      action: "product.create",
      summary: `Creó la referencia ${p.reference} «${p.name}» con ${p.variants.length} variantes`,
      entityId: p.id,
      at: at(start, 9, 15),
    });
  }

  const suppliers: Record<string, string> = {};
  for (const { key, ...s } of DEMO_SUPPLIERS)
    suppliers[key] = (
      await prisma.supplier.create({ data: { ...s, createdAt: at(start, 9) } })
    ).id;

  const customers: { id: string; weight: number; list: string }[] = [];
  for (const { list, weight, ...c } of DEMO_CUSTOMERS) {
    const created = await prisma.customer.create({
      data: { ...c, priceListId: lists[list], createdAt: at(start, 9) },
    });
    customers.push({ id: created.id, weight, list });
  }

  // ---------- Historia ----------

  /** Cantidad por talla: las tallas del medio se venden más. */
  const sizeWeight = (sizes: string[], size: string) => {
    const i = sizes.indexOf(size);
    const mid = (sizes.length - 1) / 2;
    return Math.max(0.4, 1.3 - Math.abs(i - mid) * 0.35);
  };

  /** Compra de reposición de varias referencias de un proveedor. */
  const buy = async (
    day: string,
    supplierKey: string,
    refs: typeof products,
    units: (p: (typeof products)[number]) => number,
    opts: { receive?: boolean; cancel?: boolean; costFactor?: number } = {},
  ) => {
    const items = refs.flatMap((p) =>
      p.variants.map((v) => ({
        variantId: v.id,
        quantity: Math.max(
          2,
          Math.round(
            (units(p) * sizeWeight(p.def.sizes, v.size)) / p.def.colors.length,
          ),
        ),
        unitCost: Math.round(
          p.def.cost *
            (opts.costFactor ?? 1) *
            (0.97 + rnd.next() * 0.08) *
            100,
        ),
      })),
    );
    const subtotal = items.reduce((s, i) => s + i.quantity * i.unitCost, 0);
    const expenses = [
      {
        concept: "Flete Lima",
        amount: Math.round((subtotal * 0.018) / 100) * 100,
      },
    ];
    if (supplierKey !== "pacifico" && supplierKey !== "santaclara")
      expenses.push({
        concept: "Transporte interprovincial",
        amount: Math.round((subtotal * 0.025) / 100) * 100,
      });
    if (rnd.next() < 0.4)
      expenses.push({
        concept: "Estiba y descarga",
        amount: rnd.int(8, 18) * 1000,
      });
    const created = await purchases.create(
      users.compras,
      {
        supplierId: suppliers[supplierKey],
        warehouseId: warehouses.CEN,
        invoice: `F001-${String(rnd.int(1000, 9999)).padStart(6, "0")}`,
        notes: "",
        items,
        expenses,
      },
      at(day, 10, rnd.int(0, 59)),
    );
    if (opts.cancel) {
      await prisma.purchase.update({
        where: { id: created.id },
        data: { status: "CANCELLED" },
      });
      await activity.log(prisma, users.compras, {
        module: "PURCHASES",
        action: "purchase.cancel",
        summary: `Anuló la compra C-${String(created.number).padStart(4, "0")}`,
        entityId: created.id,
        at: at(day, 17),
      });
    } else if (opts.receive !== false) {
      await purchases.receive(
        users.bodega,
        created.id,
        at(addDays(day, rnd.int(2, 4)), rnd.int(9, 12), rnd.int(0, 59)),
      );
    }
    return created;
  };

  const bySupplier = (key: string) =>
    products.filter((p) => p.def.supplier === key);

  // Inventario inicial: una compra grande por proveedor.
  await buy(
    start,
    "pacifico",
    bySupplier("pacifico"),
    (p) => 110 * p.def.demand + 20,
  );
  await buy(
    addDays(start, 1),
    "algodonera",
    bySupplier("algodonera"),
    (p) => 160 * p.def.demand + 30,
  );
  await buy(
    addDays(start, 1),
    "huallaga",
    bySupplier("huallaga"),
    (p) => 110 * p.def.demand + 20,
  );
  await buy(
    addDays(start, 2),
    "santaclara",
    bySupplier("santaclara"),
    (p) => 90 * p.def.demand + 20,
  );

  // Surtido para la tienda de Gamarra.
  const stockOf = async (variantIds: string[], warehouseId: string) => {
    const rows = await prisma.stock.findMany({
      where: { variantId: { in: variantIds }, warehouseId },
    });
    return new Map(rows.map((r) => [r.variantId, r.onHand - r.reserved]));
  };
  const allVariants = products.flatMap((p) => p.variants.map((v) => v.id));
  {
    const cen = await stockOf(allVariants, warehouses.CEN);
    await inventory.operate(
      users.bodega,
      {
        type: "TRANSFER",
        warehouseId: warehouses.CEN,
        toWarehouseId: warehouses.GAM,
        note: "Surtido inicial de la tienda de Gamarra",
        items: allVariants
          .map((id) => ({
            variantId: id,
            quantity: Math.max(1, Math.floor((cen.get(id) ?? 0) * 0.2)),
          }))
          .filter((i) => (cen.get(i.variantId) ?? 0) > 3),
      },
      at(addDays(start, 6), 15),
    );
  }

  type Pending = { id: string; dispatchOn: string };
  const pending: Pending[] = [];

  // Hasta ayer: así nada queda con fecha futura.
  for (let d = 7; d < DAYS; d++) {
    const day = addDays(start, d);
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    if (weekday === 0) continue; // domingo

    // Despachos programados.
    for (const p of pending.filter((x) => x.dispatchOn === day)) {
      await orders.dispatch(
        users.bodega,
        p.id,
        at(day, rnd.int(9, 16), rnd.int(0, 59)),
      );
    }
    pending.splice(
      0,
      pending.length,
      ...pending.filter((x) => x.dispatchOn !== day),
    );

    // Pedidos del día (0 a 2; más hacia fin de año).
    const season = d > DAYS - 40 ? 0.85 : 0.6;
    const count =
      (rnd.next() < season ? 1 : 0) + (rnd.next() < season * 0.45 ? 1 : 0);
    for (let k = 0; k < count; k++) {
      const customer = rnd.weighted(customers);
      const retail = customer.list === "tienda";
      const warehouseId = retail
        ? warehouses.GAM
        : rnd.next() < 0.85
          ? warehouses.CEN
          : warehouses.GAM;
      const refs = rnd.sample(
        products.filter((p) => rnd.next() < 0.5 + p.def.demand * 0.3),
        retail ? rnd.int(2, 4) : rnd.int(2, 5),
      );
      const stock = await stockOf(
        refs.flatMap((p) => p.variants.map((v) => v.id)),
        warehouseId,
      );
      const items: { variantId: string; quantity: number }[] = [];
      for (const p of refs) {
        const colors = rnd.sample(
          p.def.colors,
          rnd.int(1, p.def.colors.length),
        );
        for (const v of p.variants.filter((x) => colors.includes(x.color))) {
          const want = retail
            ? rnd.int(1, 2)
            : Math.round(
                rnd.int(2, customer.list === "distribuidor" ? 8 : 5) *
                  p.def.demand *
                  sizeWeight(p.def.sizes, v.size),
              );
          const qty = Math.min(want, stock.get(v.id) ?? 0);
          if (qty > 0) items.push({ variantId: v.id, quantity: qty });
        }
      }
      if (items.length === 0) continue;
      try {
        const o = await orders.create(
          users.ventas,
          { customerId: customer.id, warehouseId, notes: "", items },
          at(day, rnd.int(9, 17), rnd.int(0, 59)),
        );
        if (retail) {
          // Venta de mostrador: sale en el momento.
          await orders.dispatch(
            users.ventas,
            o.id,
            at(day, 18, rnd.int(0, 59)),
          );
        } else if (DAYS - d >= 4) {
          // Los de los últimos días quedan pendientes (comprometen stock).
          pending.push({ id: o.id, dispatchOn: addDays(day, rnd.int(1, 2)) });
        }
      } catch (e) {
        if (!(e instanceof NotEnoughStock)) throw e;
      }
    }

    // Reposición: cada 3 semanas, de lo que más se vende.
    if (d % 21 === 0 && d < DAYS - 5) {
      await buy(
        day,
        "pacifico",
        bySupplier("pacifico").filter(
          (p) => p.def.demand >= 1.3 || rnd.next() < 0.25,
        ),
        (p) => 40 * p.def.demand,
        { costFactor: 1 + d / 2000 },
      );
    }
    if (d === 50)
      await buy(
        day,
        "algodonera",
        bySupplier("algodonera"),
        (p) => 100 * p.def.demand,
        { costFactor: 1.04 },
      );
    if (d === 64)
      await buy(
        day,
        "huallaga",
        bySupplier("huallaga"),
        (p) => 50 * p.def.demand,
      );
    if (d === 85)
      await buy(day, "santaclara", bySupplier("santaclara"), () => 40, {
        costFactor: 1.03,
      });

    // Movimientos de bodega ocasionales.
    if (d % 30 === 12) {
      const p = rnd.pick(products);
      const v = rnd.pick(p.variants);
      const s = (await stockOf([v.id], warehouses.CEN)).get(v.id) ?? 0;
      if (s > 2) {
        await inventory.operate(
          users.bodega,
          {
            type: "EXIT",
            warehouseId: warehouses.CEN,
            note: "Prendas con falla de costura, devueltas al taller",
            items: [{ variantId: v.id, quantity: 2 }],
          },
          at(day, 11),
        );
      }
    }
    if (d % 30 === 20) {
      const p = rnd.pick(products);
      await inventory.operate(
        users.bodega,
        {
          type: "ENTRY",
          warehouseId: warehouses.GAM,
          note: "Devolución de cliente por cambio de talla",
          items: [{ variantId: rnd.pick(p.variants).id, quantity: 1 }],
        },
        at(day, 12),
      );
    }
    if (d % 28 === 25) {
      // Reposición de la tienda desde la bodega central.
      const refs = rnd.sample(products, 4);
      const ids = refs.flatMap((p) => p.variants.map((v) => v.id));
      const cen = await stockOf(ids, warehouses.CEN);
      const items = ids
        .map((id) => ({
          variantId: id,
          quantity: Math.min(6, Math.floor((cen.get(id) ?? 0) / 3)),
        }))
        .filter((i) => i.quantity > 0);
      if (items.length)
        await inventory.operate(
          users.bodega,
          {
            type: "TRANSFER",
            warehouseId: warehouses.CEN,
            toWarehouseId: warehouses.GAM,
            note: "Reposición semanal de la tienda",
            items,
          },
          at(day, 16),
        );
    }
  }

  // Conteo físico reciente en la tienda: dos diferencias.
  {
    const p = products.find((x) => x.def.reference === "PL-210")!;
    const ids = p.variants.slice(0, 2).map((v) => v.id);
    const gam = await prisma.stock.findMany({
      where: { variantId: { in: ids }, warehouseId: warehouses.GAM },
    });
    const items = gam
      .filter((s) => s.onHand - 1 >= s.reserved)
      .map((s, i) => ({
        variantId: s.variantId,
        quantity: i === 0 ? s.onHand - 1 : s.onHand + 1,
      }));
    if (items.length)
      await inventory.operate(
        users.bodega,
        {
          type: "ADJUSTMENT",
          warehouseId: warehouses.GAM,
          note: "Conteo físico mensual de la tienda",
          items,
        },
        at(addDays(today, -2), 19),
      );
  }

  // Una compra pedida que aún no llega y una anulada.
  await buy(addDays(today, -6), "huallaga", bySupplier("huallaga"), () => 18, {
    cancel: true,
  });
  await buy(
    addDays(today, -1),
    "pacifico",
    bySupplier("pacifico").filter((p) =>
      ["JN-501", "JN-520", "JN-530"].includes(p.def.reference),
    ),
    (p) => 60 * p.def.demand,
    { receive: false, costFactor: 1.07 },
  );

  // Un pedido anulado reciente.
  const last = await prisma.order.findFirst({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
  });
  if (last)
    await orders.cancel(users.ventas, last.id, at(addDays(today, -1), 18, 30));

  return { users, warehouses, lists, customers: customers.map((c) => c.id) };
}
