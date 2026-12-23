import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ActivityService } from "../activity/activity.service.js";
import { num, plural } from "../common/format.js";
import { page, pageSchema } from "../common/pagination.js";
import { periodSchema, resolvePeriod } from "../common/period.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  addStock,
  recordMovement,
  setCounted,
  sortLines,
  takeAvailable,
} from "./stock.js";

const id = z.string().min(1);

export const stockQuerySchema = pageSchema.extend({
  buscar: z.string().trim().max(100).optional(),
  categoria: z.string().optional(),
  bodega: z.string().optional(),
  /** "1": solo las variantes por debajo del mínimo. */
  alerta: z.enum(["1"]).optional(),
});

export const movementsQuerySchema = pageSchema.merge(periodSchema).extend({
  tipo: z
    .enum([
      "PURCHASE",
      "SALE",
      "ENTRY",
      "EXIT",
      "ADJUSTMENT",
      "TRANSFER_OUT",
      "TRANSFER_IN",
    ])
    .optional(),
  bodega: z.string().optional(),
  variante: z.string().optional(),
  buscar: z.string().trim().max(100).optional(),
});

const line = z.object({
  variantId: id,
  quantity: z.coerce
    .number()
    .int("La cantidad debe ser un número entero.")
    .min(0)
    .max(100_000),
});

export const operationSchema = z
  .object({
    /** ENTRY entrada, EXIT salida, ADJUSTMENT conteo físico, TRANSFER traslado. */
    type: z.enum(["ENTRY", "EXIT", "ADJUSTMENT", "TRANSFER"]),
    warehouseId: id,
    toWarehouseId: id.optional(),
    note: z
      .string()
      .trim()
      .min(3, "Escribe el motivo (al menos 3 letras).")
      .max(300),
    items: z.array(line).min(1, "Agrega al menos una prenda.").max(200),
  })
  .superRefine((op, ctx) => {
    if (op.type === "TRANSFER") {
      if (!op.toWarehouseId) {
        ctx.addIssue({
          code: "custom",
          message: "Elige la bodega de destino.",
          path: ["toWarehouseId"],
        });
      } else if (op.toWarehouseId === op.warehouseId) {
        ctx.addIssue({
          code: "custom",
          message: "Las bodegas de origen y destino deben ser distintas.",
          path: ["toWarehouseId"],
        });
      }
    }
    if (op.type !== "ADJUSTMENT" && op.items.some((i) => i.quantity < 1)) {
      ctx.addIssue({
        code: "custom",
        message: "Cada cantidad debe ser al menos 1.",
        path: ["items"],
      });
    }
    const ids = op.items.map((i) => i.variantId);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: "custom",
        message: "Hay una prenda repetida en la lista.",
        path: ["items"],
      });
    }
  });
export type Operation = z.output<typeof operationSchema>;

const TYPE_NAMES = {
  ENTRY: "Entrada",
  EXIT: "Salida",
  ADJUSTMENT: "Ajuste por conteo",
  TRANSFER: "Traslado",
} as const;

const variantInclude = {
  product: {
    select: {
      id: true,
      reference: true,
      name: true,
      category: { select: { name: true } },
    },
  },
} satisfies Prisma.VariantInclude;

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  warehouses() {
    return this.prisma.warehouse.findMany({ orderBy: { code: "asc" } });
  }

  /** Existencias por variante y bodega: total, comprometidas y disponibles. */
  async stock(q: z.output<typeof stockQuerySchema>) {
    const where: Prisma.VariantWhereInput = {
      active: true,
      product: { active: true },
    };
    if (q.categoria) where.product = { active: true, categoryId: q.categoria };
    if (q.buscar) {
      where.OR = [
        { sku: { contains: q.buscar, mode: "insensitive" } },
        { color: { contains: q.buscar, mode: "insensitive" } },
        { product: { name: { contains: q.buscar, mode: "insensitive" } } },
        { product: { reference: { contains: q.buscar, mode: "insensitive" } } },
      ];
    }
    const [warehouses, variants] = await Promise.all([
      this.warehouses(),
      this.prisma.variant.findMany({
        where,
        include: { ...variantInclude, stocks: true },
        orderBy: [
          { product: { reference: "asc" } },
          { color: "asc" },
          { sizeOrder: "asc" },
        ],
      }),
    ]);

    let rows = variants.map((v) => {
      const per = warehouses.map((w) => {
        const s = v.stocks.find((x) => x.warehouseId === w.id);
        const onHand = s?.onHand ?? 0;
        const reserved = s?.reserved ?? 0;
        return {
          warehouseId: w.id,
          onHand,
          reserved,
          available: onHand - reserved,
        };
      });
      const scoped = q.bodega
        ? per.filter((p) => p.warehouseId === q.bodega)
        : per;
      const onHand = scoped.reduce((s, p) => s + p.onHand, 0);
      const reserved = scoped.reduce((s, p) => s + p.reserved, 0);
      const totalAvailable = per.reduce((s, p) => s + p.available, 0);
      return {
        variantId: v.id,
        sku: v.sku,
        size: v.size,
        color: v.color,
        product: {
          id: v.product.id,
          reference: v.product.reference,
          name: v.product.name,
          category: v.product.category.name,
        },
        minStock: v.minStock,
        avgCost: num(v.avgCost),
        warehouses: per,
        onHand,
        reserved,
        available: onHand - reserved,
        /** La alerta mira el disponible de todas las bodegas. */
        lowStock: totalAvailable < v.minStock,
      };
    });
    if (q.alerta) rows = rows.filter((r) => r.lowStock);

    const totals = rows.reduce(
      (t, r) => ({
        onHand: t.onHand + r.onHand,
        reserved: t.reserved + r.reserved,
        available: t.available + r.available,
        value: t.value + r.onHand * r.avgCost,
      }),
      { onHand: 0, reserved: 0, available: 0, value: 0 },
    );
    const start = (q.pagina - 1) * q.porPagina;
    return {
      ...page(rows.slice(start, start + q.porPagina), rows.length, q),
      warehouses,
      totals: { ...totals, value: Math.round(totals.value) },
      lowStockCount: q.alerta
        ? rows.length
        : rows.filter((r) => r.lowStock).length,
    };
  }

  /** Variantes por debajo del mínimo (disponible de todas las bodegas). */
  async alerts() {
    const rows = await this.prisma.$queryRaw<
      {
        variantId: string;
        sku: string;
        size: string;
        color: string;
        reference: string;
        name: string;
        minStock: number;
        available: number;
      }[]
    >`
      SELECT v."id" AS "variantId", v."sku", v."size", v."color", p."reference", p."name",
        v."minStock", COALESCE(SUM(s."onHand" - s."reserved"), 0)::int AS "available"
      FROM "Variant" v
      JOIN "Product" p ON p."id" = v."productId"
      LEFT JOIN "Stock" s ON s."variantId" = v."id"
      WHERE v."active" AND p."active"
      GROUP BY v."id", p."id"
      HAVING COALESCE(SUM(s."onHand" - s."reserved"), 0) < v."minStock"
      ORDER BY COALESCE(SUM(s."onHand" - s."reserved"), 0)::float / NULLIF(v."minStock", 0), p."reference"`;
    return rows;
  }

  /** Historial de movimientos, del más nuevo al más viejo. */
  async movements(q: z.output<typeof movementsQuerySchema>) {
    const where: Prisma.StockMovementWhereInput = {};
    if (q.desde || q.hasta) {
      const p = resolvePeriod(q);
      where.createdAt = { gte: p.from, lt: p.to };
    }
    if (q.tipo) where.type = q.tipo;
    if (q.bodega) where.warehouseId = q.bodega;
    if (q.variante) where.variantId = q.variante;
    if (q.buscar) {
      where.OR = [
        { variant: { sku: { contains: q.buscar, mode: "insensitive" } } },
        {
          variant: {
            product: { name: { contains: q.buscar, mode: "insensitive" } },
          },
        },
        { note: { contains: q.buscar, mode: "insensitive" } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        include: {
          variant: {
            select: {
              sku: true,
              size: true,
              color: true,
              product: { select: { reference: true, name: true } },
            },
          },
          warehouse: { select: { code: true, name: true } },
          user: { select: { name: true } },
          purchase: { select: { id: true, number: true } },
          order: { select: { id: true, number: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (q.pagina - 1) * q.porPagina,
        take: q.porPagina,
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
    return page(
      items.map((m) => ({ ...m, unitCost: num(m.unitCost) })),
      total,
      q,
    );
  }

  /** Entrada, salida, ajuste por conteo o traslado de varias prendas a la vez. */
  async operate(userId: string | null, op: Operation, at?: Date) {
    const variants = await this.prisma.variant.findMany({
      where: { id: { in: op.items.map((i) => i.variantId) } },
      select: { id: true, sku: true, avgCost: true },
    });
    if (variants.length !== op.items.length) {
      throw new NotFoundException("Alguna de las prendas ya no existe.");
    }
    const warehouseIds = [op.warehouseId, op.toWarehouseId].filter(
      Boolean,
    ) as string[];
    const found = await this.prisma.warehouse.count({
      where: { id: { in: warehouseIds } },
    });
    if (found !== warehouseIds.length)
      throw new NotFoundException("La bodega no existe.");

    const byId = new Map(variants.map((v) => [v.id, v]));
    const lines = sortLines(
      op.items.map((i) => ({ ...i, warehouseId: op.warehouseId })),
    );
    const transferId = op.type === "TRANSFER" ? randomUUID() : undefined;

    return this.prisma.$transaction(async (tx) => {
      let units = 0;
      for (const item of lines) {
        const v = byId.get(item.variantId)!;
        const base = {
          variantId: v.id,
          userId,
          note: op.note,
          unitCost: num(v.avgCost),
          at,
        };
        const from = { variantId: v.id, warehouseId: op.warehouseId };

        if (op.type === "ENTRY") {
          const balance = await addStock(tx, from, item.quantity);
          await recordMovement(tx, {
            ...base,
            ...from,
            type: "ENTRY",
            quantity: item.quantity,
            balanceAfter: balance,
          });
          units += item.quantity;
        } else if (op.type === "EXIT") {
          const balance = await takeAvailable(tx, from, item.quantity, v.sku);
          await recordMovement(tx, {
            ...base,
            ...from,
            type: "EXIT",
            quantity: -item.quantity,
            balanceAfter: balance,
          });
          units += item.quantity;
        } else if (op.type === "ADJUSTMENT") {
          const delta = await setCounted(tx, from, item.quantity, v.sku);
          if (delta !== 0) {
            await recordMovement(tx, {
              ...base,
              ...from,
              type: "ADJUSTMENT",
              quantity: delta,
              balanceAfter: item.quantity,
            });
          }
          units += Math.abs(delta);
        } else {
          const to = { variantId: v.id, warehouseId: op.toWarehouseId! };
          const out = await takeAvailable(tx, from, item.quantity, v.sku);
          await recordMovement(tx, {
            ...base,
            ...from,
            type: "TRANSFER_OUT",
            quantity: -item.quantity,
            balanceAfter: out,
            transferId,
          });
          const inn = await addStock(tx, to, item.quantity);
          await recordMovement(tx, {
            ...base,
            ...to,
            type: "TRANSFER_IN",
            quantity: item.quantity,
            balanceAfter: inn,
            transferId,
          });
          units += item.quantity;
        }
      }
      if (op.type === "ADJUSTMENT" && units === 0) {
        throw new BadRequestException(
          "El conteo coincide con el sistema: no hay nada que ajustar.",
        );
      }
      await this.activity.log(tx, userId, {
        module: "INVENTORY",
        action: `inventory.${op.type.toLowerCase()}`,
        summary: `${TYPE_NAMES[op.type]}: ${plural(lines.length, "variante", "variantes")}, ${plural(units, "prenda", "prendas")}. ${op.note}`,
        entityId: transferId,
        at,
      });
      return { ok: true, variants: lines.length, units };
    });
  }
}
