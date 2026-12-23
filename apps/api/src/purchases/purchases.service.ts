import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { ActivityService } from "../activity/activity.service.js";
import { rethrowUnique } from "../common/errors.js";
import { num, plural, purchaseCode, soles } from "../common/format.js";
import { landedCosts, weightedAverage } from "../common/money.js";
import { page, pageSchema } from "../common/pagination.js";
import { periodSchema, resolvePeriod } from "../common/period.js";
import type { Prisma } from "../generated/prisma/client.js";
import { addStock, lockVariants, recordMovement } from "../inventory/stock.js";
import { PrismaService } from "../prisma/prisma.service.js";

const opt = (max: number) => z.string().trim().max(max).default("");

export const supplierSchema = z.object({
  name: z.string().trim().min(2, "Escribe la razón social.").max(120),
  ruc: z
    .string()
    .trim()
    .regex(/^\d{11}$/, "El RUC tiene 11 dígitos."),
  contact: opt(80),
  phone: opt(30),
  email: z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email("Escribe un correo válido.")),
    ])
    .default(""),
  city: opt(60),
});

export const purchaseListSchema = pageSchema.merge(periodSchema).extend({
  estado: z.enum(["ORDERED", "RECEIVED", "CANCELLED"]).optional(),
  proveedor: z.string().optional(),
});

export const purchaseSchema = z.object({
  supplierId: z.string().min(1, "Elige el proveedor."),
  warehouseId: z.string().min(1, "Elige la bodega."),
  invoice: opt(40),
  notes: opt(500),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.coerce
          .number()
          .int()
          .min(1, "La cantidad debe ser al menos 1.")
          .max(100_000),
        unitCost: z.coerce
          .number()
          .int("El costo va en céntimos.")
          .min(0)
          .max(10_000_000),
      }),
    )
    .min(1, "Agrega al menos una prenda.")
    .max(300)
    .refine(
      (xs) => new Set(xs.map((x) => x.variantId)).size === xs.length,
      "Hay una prenda repetida en la compra.",
    ),
  expenses: z
    .array(
      z.object({
        concept: z
          .string()
          .trim()
          .min(2, "Escribe el concepto del gasto.")
          .max(80),
        amount: z.coerce
          .number()
          .int()
          .min(1, "El gasto debe ser mayor que 0.")
          .max(10_000_000),
      }),
    )
    .max(10)
    .default([]),
});
export type PurchaseInput = z.output<typeof purchaseSchema>;

const detailInclude = {
  supplier: true,
  warehouse: true,
  createdBy: { select: { name: true } },
  expenses: true,
  items: {
    orderBy: { id: "asc" },
    include: {
      variant: {
        select: {
          sku: true,
          size: true,
          color: true,
          avgCost: true,
          product: { select: { id: true, reference: true, name: true } },
        },
      },
    },
  },
} satisfies Prisma.PurchaseInclude;

@Injectable()
export class PurchasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  // ---------- Proveedores ----------

  async suppliers() {
    const rows = await this.prisma.supplier.findMany({
      orderBy: { name: "asc" },
      include: {
        purchases: {
          where: { status: "RECEIVED" },
          select: { subtotal: true, expensesTotal: true, receivedAt: true },
        },
      },
    });
    return rows.map(({ purchases, ...s }) => ({
      ...s,
      purchaseCount: purchases.length,
      purchasedTotal: purchases.reduce(
        (t, p) => t + p.subtotal + p.expensesTotal,
        0,
      ),
      lastPurchase:
        purchases
          .map((p) => p.receivedAt)
          .sort()
          .at(-1) ?? null,
    }));
  }

  async saveSupplier(
    userId: string,
    input: z.output<typeof supplierSchema>,
    id?: string,
  ) {
    try {
      const s = id
        ? await this.prisma.supplier.update({ where: { id }, data: input })
        : await this.prisma.supplier.create({ data: input });
      await this.activity.log(this.prisma, userId, {
        module: "PURCHASES",
        action: id ? "supplier.update" : "supplier.create",
        summary: `${id ? "Editó" : "Registró"} el proveedor ${s.name}`,
        entityId: s.id,
      });
      return s;
    } catch (e) {
      rethrowUnique(e, "Ya hay un proveedor con ese RUC.");
    }
  }

  // ---------- Compras ----------

  async list(q: z.output<typeof purchaseListSchema>) {
    const where: Prisma.PurchaseWhereInput = {};
    if (q.estado) where.status = q.estado;
    if (q.proveedor) where.supplierId = q.proveedor;
    if (q.desde || q.hasta) {
      const p = resolvePeriod(q);
      where.createdAt = { gte: p.from, lt: p.to };
    }
    const [items, total] = await Promise.all([
      this.prisma.purchase.findMany({
        where,
        include: {
          supplier: { select: { name: true } },
          warehouse: { select: { code: true, name: true } },
          _count: { select: { items: true } },
          items: { select: { quantity: true } },
        },
        orderBy: { number: "desc" },
        skip: (q.pagina - 1) * q.porPagina,
        take: q.porPagina,
      }),
      this.prisma.purchase.count({ where }),
    ]);
    return page(
      items.map(({ items: lines, ...p }) => ({
        ...p,
        units: lines.reduce((s, l) => s + l.quantity, 0),
      })),
      total,
      q,
    );
  }

  async detail(id: string) {
    const p = await this.prisma.purchase.findUnique({
      where: { id },
      include: detailInclude,
    });
    if (!p) throw new NotFoundException("La compra no existe.");
    return {
      ...p,
      items: p.items.map((i) => ({
        ...i,
        landedCost: i.landedCost === null ? null : num(i.landedCost),
        variant: { ...i.variant, avgCost: num(i.variant.avgCost) },
      })),
    };
  }

  /** Registra la compra como pedida al proveedor. Aún no mueve stock. */
  async create(userId: string | null, input: PurchaseInput, at?: Date) {
    const p = await this.prisma.$transaction(async (tx) => {
      const created = await tx.purchase.create({
        data: {
          supplierId: input.supplierId,
          warehouseId: input.warehouseId,
          invoice: input.invoice,
          notes: input.notes,
          createdById: userId,
          createdAt: at,
          ...totals(input),
          items: { create: input.items },
          expenses: { create: input.expenses },
        },
        include: { supplier: true },
      });
      await this.activity.log(tx, userId, {
        module: "PURCHASES",
        action: "purchase.create",
        summary: `Registró la compra ${purchaseCode(created.number)} a ${created.supplier.name} por ${soles(created.subtotal + created.expensesTotal)}`,
        entityId: created.id,
        at,
      });
      return created;
    });
    return this.detail(p.id);
  }

  /** Cambia una compra que aún no se recibe (reemplaza líneas y gastos). */
  async update(userId: string, id: string, input: PurchaseInput) {
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.purchase.updateMany({
        where: { id, status: "ORDERED" },
        data: {
          supplierId: input.supplierId,
          warehouseId: input.warehouseId,
          invoice: input.invoice,
          notes: input.notes,
          ...totals(input),
        },
      });
      if (changed.count !== 1) throw await this.notEditable(id);
      await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
      await tx.purchaseExpense.deleteMany({ where: { purchaseId: id } });
      await tx.purchaseItem.createMany({
        data: input.items.map((i) => ({ ...i, purchaseId: id })),
      });
      await tx.purchaseExpense.createMany({
        data: input.expenses.map((e) => ({ ...e, purchaseId: id })),
      });
      const p = await tx.purchase.findUniqueOrThrow({ where: { id } });
      await this.activity.log(tx, userId, {
        module: "PURCHASES",
        action: "purchase.update",
        summary: `Editó la compra ${purchaseCode(p.number)}`,
        entityId: id,
      });
    });
    return this.detail(id);
  }

  /**
   * Recibe la compra en la bodega, en una sola transacción:
   * 1. Pasa de ORDERED a RECEIVED con una actualización condicional (si dos
   *    personas la reciben a la vez, solo una lo logra).
   * 2. Reparte los gastos adicionales entre las líneas según su valor.
   * 3. Bloquea las variantes y recalcula su costo promedio ponderado con la
   *    existencia de todas las bodegas.
   * 4. Suma el stock y deja el movimiento en el historial.
   */
  async receive(userId: string | null, id: string, at?: Date) {
    const receivedAt = at ?? new Date();
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.purchase.updateMany({
        where: { id, status: "ORDERED" },
        data: { status: "RECEIVED", receivedAt },
      });
      if (changed.count !== 1) throw await this.notEditable(id);
      const p = await tx.purchase.findUniqueOrThrow({
        where: { id },
        include: { items: true, supplier: true },
      });

      const landed = landedCosts(p.items, p.expensesTotal);
      const current = await lockVariants(
        tx,
        p.items.map((i) => i.variantId),
      );
      const lines = p.items
        .map((item, i) => ({ item, landed: landed[i] }))
        .sort((a, b) => a.item.variantId.localeCompare(b.item.variantId));

      for (const { item, landed: cost } of lines) {
        const before = current.get(item.variantId)!;
        const avgCost = weightedAverage(
          before.total,
          before.avgCost,
          item.quantity,
          cost,
        );
        await tx.variant.update({
          where: { id: item.variantId },
          data: { avgCost },
        });
        await tx.purchaseItem.update({
          where: { id: item.id },
          data: { landedCost: cost },
        });
        const balance = await addStock(
          tx,
          { variantId: item.variantId, warehouseId: p.warehouseId },
          item.quantity,
        );
        await recordMovement(tx, {
          type: "PURCHASE",
          variantId: item.variantId,
          warehouseId: p.warehouseId,
          quantity: item.quantity,
          balanceAfter: balance,
          unitCost: cost,
          purchaseId: p.id,
          note: `Compra ${purchaseCode(p.number)} · ${p.supplier.name}`,
          userId,
          at: receivedAt,
        });
      }
      const units = p.items.reduce((s, i) => s + i.quantity, 0);
      await this.activity.log(tx, userId, {
        module: "PURCHASES",
        action: "purchase.receive",
        summary: `Recibió la compra ${purchaseCode(p.number)} de ${p.supplier.name} (${plural(units, "prenda", "prendas")})`,
        entityId: p.id,
        at: receivedAt,
      });
    });
    return this.detail(id);
  }

  async cancel(userId: string, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.purchase.updateMany({
        where: { id, status: "ORDERED" },
        data: { status: "CANCELLED" },
      });
      if (changed.count !== 1) throw await this.notEditable(id);
      const p = await tx.purchase.findUniqueOrThrow({ where: { id } });
      await this.activity.log(tx, userId, {
        module: "PURCHASES",
        action: "purchase.cancel",
        summary: `Anuló la compra ${purchaseCode(p.number)}`,
        entityId: id,
      });
    });
    return this.detail(id);
  }

  private async notEditable(id: string) {
    const p = await this.prisma.purchase.findUnique({ where: { id } });
    if (!p) return new NotFoundException("La compra no existe.");
    return new ConflictException(
      p.status === "RECEIVED"
        ? "La compra ya fue recibida."
        : "La compra está anulada.",
    );
  }
}

function totals(input: PurchaseInput) {
  return {
    subtotal: input.items.reduce((s, i) => s + i.quantity * i.unitCost, 0),
    expensesTotal: input.expenses.reduce((s, e) => s + e.amount, 0),
  };
}
