import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { allows } from "../auth/permissions.js";
import type { AuthUser } from "../auth/auth.decorators.js";
import { num, orderCode, purchaseCode } from "../common/format.js";
import { marginPercent } from "../common/money.js";
import {
  addDays,
  limaToday,
  periodSchema,
  resolvePeriod,
} from "../common/period.js";
import { PrismaService } from "../prisma/prisma.service.js";

export const reportQuerySchema = periodSchema.extend({
  bodega: z.string().optional(),
  categoria: z.string().optional(),
});
export type ReportQuery = z.output<typeof reportQuerySchema>;

export const REPORTS = [
  "valorizado",
  "rotacion",
  "rentabilidad",
  "compras",
  "ventas",
] as const;
export type ReportName = (typeof REPORTS)[number];

/** Clasificación de rotación según los días que dura el stock al ritmo de venta. */
export function rotationClass(daysOfStock: number | null) {
  if (daysOfStock === null) return "Sin ventas";
  if (daysOfStock <= 45) return "Alta";
  if (daysOfStock <= 120) return "Media";
  return "Baja";
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Inventario valorizado: existencia × costo promedio, por referencia. */
  async valuation(q: ReportQuery) {
    const rows = await this.prisma.$queryRaw<
      {
        productId: string;
        reference: string;
        name: string;
        category: string;
        units: number;
        reserved: number;
        value: string;
      }[]
    >`
      SELECT p."id" AS "productId", p."reference", p."name", c."name" AS "category",
        COALESCE(SUM(s."onHand"), 0)::int AS "units",
        COALESCE(SUM(s."reserved"), 0)::int AS "reserved",
        COALESCE(SUM(s."onHand" * v."avgCost"), 0)::text AS "value"
      FROM "Product" p
      JOIN "Category" c ON c."id" = p."categoryId"
      JOIN "Variant" v ON v."productId" = p."id"
      LEFT JOIN "Stock" s ON s."variantId" = v."id"
        AND (${q.bodega ?? null}::text IS NULL OR s."warehouseId" = ${q.bodega ?? null})
      WHERE (${q.categoria ?? null}::text IS NULL OR p."categoryId" = ${q.categoria ?? null})
      GROUP BY p."id", c."name"
      HAVING COALESCE(SUM(s."onHand"), 0) > 0
      ORDER BY SUM(s."onHand" * v."avgCost") DESC NULLS LAST`;
    const items = rows.map((r) => {
      const value = Math.round(Number(r.value));
      return {
        ...r,
        value,
        avgCost: r.units ? Math.round(value / r.units) : 0,
      };
    });
    const total = items.reduce(
      (t, r) => ({
        units: t.units + r.units,
        reserved: t.reserved + r.reserved,
        value: t.value + r.value,
      }),
      { units: 0, reserved: 0, value: 0 },
    );
    const groups = new Map<
      string,
      { category: string; units: number; value: number }
    >();
    for (const r of items) {
      const g = groups.get(r.category) ?? {
        category: r.category,
        units: 0,
        value: 0,
      };
      g.units += r.units;
      g.value += r.value;
      groups.set(r.category, g);
    }
    const byCategory = [...groups.values()].sort((a, b) => b.value - a.value);
    return { items, total, byCategory };
  }

  /**
   * Rotación por referencia en el periodo: prendas vendidas / existencia
   * promedio (inicio y fin del periodo, reconstruidos con los movimientos),
   * y cuántos días alcanza el stock actual al ritmo de venta.
   */
  async rotation(q: ReportQuery) {
    const p = resolvePeriod(q);
    const rows = await this.prisma.$queryRaw<
      {
        productId: string;
        reference: string;
        name: string;
        category: string;
        sold: number;
        onHand: number;
        netInPeriod: number;
        netAfter: number;
      }[]
    >`
      SELECT p."id" AS "productId", p."reference", p."name", c."name" AS "category",
        COALESCE((SELECT -SUM(m."quantity") FROM "StockMovement" m JOIN "Variant" v ON v."id" = m."variantId"
          WHERE v."productId" = p."id" AND m."type" = 'SALE' AND m."createdAt" >= ${p.from} AND m."createdAt" < ${p.to}), 0)::int AS "sold",
        COALESCE((SELECT SUM(s."onHand") FROM "Stock" s JOIN "Variant" v ON v."id" = s."variantId" WHERE v."productId" = p."id"), 0)::int AS "onHand",
        COALESCE((SELECT SUM(m."quantity") FROM "StockMovement" m JOIN "Variant" v ON v."id" = m."variantId"
          WHERE v."productId" = p."id" AND m."createdAt" >= ${p.from} AND m."createdAt" < ${p.to}), 0)::int AS "netInPeriod",
        COALESCE((SELECT SUM(m."quantity") FROM "StockMovement" m JOIN "Variant" v ON v."id" = m."variantId"
          WHERE v."productId" = p."id" AND m."createdAt" >= ${p.to}), 0)::int AS "netAfter"
      FROM "Product" p JOIN "Category" c ON c."id" = p."categoryId"
      WHERE p."active" AND (${q.categoria ?? null}::text IS NULL OR p."categoryId" = ${q.categoria ?? null})
      ORDER BY p."reference"`;
    const items = rows
      .map((r) => {
        const end = r.onHand - r.netAfter;
        const start = end - r.netInPeriod;
        const avgStock = (start + end) / 2;
        const perDay = r.sold / p.days;
        const daysOfStock = perDay > 0 ? Math.round(r.onHand / perDay) : null;
        return {
          productId: r.productId,
          reference: r.reference,
          name: r.name,
          category: r.category,
          sold: r.sold,
          startStock: start,
          endStock: end,
          onHand: r.onHand,
          rotation:
            avgStock > 0 ? Math.round((r.sold / avgStock) * 100) / 100 : 0,
          daysOfStock,
          class: rotationClass(daysOfStock),
        };
      })
      .sort((a, b) => b.rotation - a.rotation);
    return { period: { desde: p.desde, hasta: p.hasta, days: p.days }, items };
  }

  /** Rentabilidad por referencia: pedidos despachados en el periodo. */
  async profitability(q: ReportQuery) {
    const p = resolvePeriod(q);
    const rows = await this.prisma.$queryRaw<
      {
        productId: string;
        reference: string;
        name: string;
        category: string;
        units: number;
        revenue: string;
        cost: string;
      }[]
    >`
      SELECT pr."id" AS "productId", pr."reference", pr."name", c."name" AS "category",
        SUM(i."quantity")::int AS "units",
        SUM(i."lineTotal" * (100 - o."discountPct") / 100.0)::text AS "revenue",
        SUM(i."quantity" * COALESCE(i."unitCost", 0))::text AS "cost"
      FROM "OrderItem" i
      JOIN "Order" o ON o."id" = i."orderId"
      JOIN "Variant" v ON v."id" = i."variantId"
      JOIN "Product" pr ON pr."id" = v."productId"
      JOIN "Category" c ON c."id" = pr."categoryId"
      WHERE o."status" = 'DISPATCHED' AND o."dispatchedAt" >= ${p.from} AND o."dispatchedAt" < ${p.to}
        AND (${q.categoria ?? null}::text IS NULL OR pr."categoryId" = ${q.categoria ?? null})
        AND (${q.bodega ?? null}::text IS NULL OR o."warehouseId" = ${q.bodega ?? null})
      GROUP BY pr."id", c."name"`;
    const items = rows
      .map((r) => {
        const revenue = Math.round(Number(r.revenue));
        const cost = Math.round(Number(r.cost));
        return {
          ...r,
          revenue,
          cost,
          margin: revenue - cost,
          marginPct: marginPercent(revenue, cost),
          avgPrice: r.units ? Math.round(revenue / r.units) : 0,
        };
      })
      .sort((a, b) => b.margin - a.margin);
    const revenue = items.reduce((s, r) => s + r.revenue, 0);
    const cost = items.reduce((s, r) => s + r.cost, 0);
    return {
      period: { desde: p.desde, hasta: p.hasta, days: p.days },
      items,
      total: {
        units: items.reduce((s, r) => s + r.units, 0),
        revenue,
        cost,
        margin: revenue - cost,
        marginPct: marginPercent(revenue, cost),
      },
    };
  }

  /** Historial de compras recibidas en el periodo. */
  async purchases(q: ReportQuery) {
    const p = resolvePeriod(q);
    const rows = await this.prisma.purchase.findMany({
      where: {
        status: "RECEIVED",
        receivedAt: { gte: p.from, lt: p.to },
        ...(q.bodega ? { warehouseId: q.bodega } : {}),
      },
      include: {
        supplier: { select: { name: true } },
        warehouse: { select: { name: true } },
        items: { select: { quantity: true } },
      },
      orderBy: { receivedAt: "desc" },
    });
    const items = rows.map((r) => ({
      id: r.id,
      code: purchaseCode(r.number),
      receivedAt: r.receivedAt!,
      supplier: r.supplier.name,
      warehouse: r.warehouse.name,
      invoice: r.invoice,
      units: r.items.reduce((s, i) => s + i.quantity, 0),
      subtotal: r.subtotal,
      expenses: r.expensesTotal,
      total: r.subtotal + r.expensesTotal,
    }));
    return {
      period: { desde: p.desde, hasta: p.hasta, days: p.days },
      items,
      total: {
        units: sum(items, "units"),
        subtotal: sum(items, "subtotal"),
        expenses: sum(items, "expenses"),
        total: sum(items, "total"),
      },
    };
  }

  /** Historial de pedidos creados en el periodo, con su margen si ya salieron. */
  async sales(q: ReportQuery) {
    const p = resolvePeriod(q);
    const rows = await this.prisma.order.findMany({
      where: {
        createdAt: { gte: p.from, lt: p.to },
        ...(q.bodega ? { warehouseId: q.bodega } : {}),
      },
      include: {
        customer: { select: { name: true, city: true } },
        items: { select: { quantity: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const STATUS = {
      PENDING: "Pendiente",
      DISPATCHED: "Despachado",
      CANCELLED: "Anulado",
    } as const;
    const items = rows.map((r) => ({
      id: r.id,
      code: orderCode(r.number),
      createdAt: r.createdAt,
      dispatchedAt: r.dispatchedAt,
      customer: r.customer.name,
      city: r.customer.city,
      status: STATUS[r.status],
      units: r.items.reduce((s, i) => s + i.quantity, 0),
      subtotal: r.subtotal,
      discount: r.discount,
      total: r.total,
      cost: r.costTotal,
      margin: r.costTotal === null ? null : r.total - r.costTotal,
    }));
    const live = items.filter((i) => i.status !== "Anulado");
    return {
      period: { desde: p.desde, hasta: p.hasta, days: p.days },
      items,
      total: {
        units: sum(live, "units"),
        subtotal: sum(live, "subtotal"),
        discount: sum(live, "discount"),
        total: sum(live, "total"),
      },
    };
  }

  /** Resumen de la pantalla de inicio. Las cifras de costo solo con Reportes. */
  async dashboard(user: AuthUser) {
    const today = limaToday();
    const monthStart = `${today.slice(0, 8)}01`;
    const month = resolvePeriod({ desde: monthStart, hasta: today });
    const weeks = resolvePeriod({
      desde: addDays(today, -7 * 8 + 1),
      hasta: today,
    });

    const [stock, pending, alerts, weekly, monthSales, recent] =
      await Promise.all([
        this.prisma.$queryRaw<
          { units: number; reserved: number; value: string }[]
        >`
        SELECT COALESCE(SUM(s."onHand"), 0)::int AS "units", COALESCE(SUM(s."reserved"), 0)::int AS "reserved",
          COALESCE(SUM(s."onHand" * v."avgCost"), 0)::text AS "value"
        FROM "Stock" s JOIN "Variant" v ON v."id" = s."variantId"`,
        this.prisma.order.aggregate({
          where: { status: "PENDING" },
          _count: true,
          _sum: { total: true },
        }),
        this.prisma.$queryRaw<
          {
            variantId: string;
            sku: string;
            reference: string;
            name: string;
            size: string;
            color: string;
            minStock: number;
            available: number;
          }[]
        >`
        SELECT v."id" AS "variantId", v."sku", p."reference", p."name", v."size", v."color", v."minStock",
          COALESCE(SUM(s."onHand" - s."reserved"), 0)::int AS "available"
        FROM "Variant" v JOIN "Product" p ON p."id" = v."productId"
        LEFT JOIN "Stock" s ON s."variantId" = v."id"
        WHERE v."active" AND p."active"
        GROUP BY v."id", p."id"
        HAVING COALESCE(SUM(s."onHand" - s."reserved"), 0) < v."minStock"
        ORDER BY COALESCE(SUM(s."onHand" - s."reserved"), 0)::float / NULLIF(v."minStock", 0), p."reference"`,
        this.prisma.$queryRaw<{ week: number; total: string; cost: string }[]>`
        SELECT FLOOR(EXTRACT(EPOCH FROM (o."dispatchedAt" - ${weeks.from}::timestamptz)) / 604800)::int AS "week",
          SUM(o."total")::text AS "total", SUM(COALESCE(o."costTotal", 0))::text AS "cost"
        FROM "Order" o
        WHERE o."status" = 'DISPATCHED' AND o."dispatchedAt" >= ${weeks.from} AND o."dispatchedAt" < ${weeks.to}
        GROUP BY 1`,
        this.prisma.order.aggregate({
          where: {
            status: "DISPATCHED",
            dispatchedAt: { gte: month.from, lt: month.to },
          },
          _count: true,
          _sum: { total: true, costTotal: true },
        }),
        this.prisma.stockMovement.findMany({
          orderBy: { createdAt: "desc" },
          take: 8,
          include: {
            variant: {
              select: { sku: true, product: { select: { name: true } } },
            },
            warehouse: { select: { code: true } },
            user: { select: { name: true } },
          },
        }),
      ]);

    const finance = allows(user.permissions, [
      { module: "REPORTS", level: "VIEW" },
    ]);
    const salesWeeks = Array.from({ length: 8 }, (_, i) => {
      const row = weekly.find((w) => w.week === i);
      return {
        start: addDays(weeks.desde, i * 7),
        total: row ? Number(row.total) : 0,
        cost: finance && row ? Number(row.cost) : null,
      };
    });
    const monthTotal = monthSales._sum.total ?? 0;
    const monthCost = monthSales._sum.costTotal ?? 0;
    return {
      today,
      stock: {
        units: stock[0].units,
        reserved: stock[0].reserved,
        value: finance ? Math.round(Number(stock[0].value)) : null,
      },
      pending: { count: pending._count, total: pending._sum.total ?? 0 },
      month: {
        orders: monthSales._count,
        total: monthTotal,
        margin: finance ? monthTotal - monthCost : null,
        marginPct: finance ? marginPercent(monthTotal, monthCost) : null,
      },
      alerts: { count: alerts.length, items: alerts.slice(0, 6) },
      salesWeeks,
      recentMovements: recent.map((m) => ({ ...m, unitCost: num(m.unitCost) })),
    };
  }
}

function sum<T>(
  rows: T[],
  key: { [K in keyof T]: T[K] extends number ? K : never }[keyof T],
) {
  return rows.reduce((s, r) => s + (r[key] as number), 0);
}
