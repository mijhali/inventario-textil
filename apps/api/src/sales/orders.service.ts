import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { ActivityService } from "../activity/activity.service.js";
import { num, orderCode, plural, soles } from "../common/format.js";
import { discountAmount, priceForQuantity } from "../common/money.js";
import { page, pageSchema } from "../common/pagination.js";
import { periodSchema, resolvePeriod } from "../common/period.js";
import type { Prisma } from "../generated/prisma/client.js";
import {
  consumeReserved,
  recordMovement,
  release,
  reserve,
  sortLines,
} from "../inventory/stock.js";
import { PrismaService } from "../prisma/prisma.service.js";

export const MAX_DISCOUNT = 30;

export const orderSchema = z.object({
  customerId: z.string().min(1, "Elige el cliente."),
  warehouseId: z.string().min(1, "Elige la bodega de despacho."),
  /** Sin valor, se usa el descuento habitual del cliente. */
  discountPct: z.coerce
    .number()
    .int()
    .min(0)
    .max(MAX_DISCOUNT, `El descuento máximo es ${MAX_DISCOUNT} %.`)
    .optional(),
  notes: z.string().trim().max(500).default(""),
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.coerce
          .number()
          .int()
          .min(1, "La cantidad debe ser al menos 1.")
          .max(100_000),
      }),
    )
    .min(1, "Agrega al menos una prenda.")
    .max(300)
    .refine(
      (xs) => new Set(xs.map((x) => x.variantId)).size === xs.length,
      "Hay una prenda repetida en el pedido.",
    ),
});
export type OrderInput = z.output<typeof orderSchema>;

export const orderListSchema = pageSchema.merge(periodSchema).extend({
  estado: z.enum(["PENDING", "DISPATCHED", "CANCELLED"]).optional(),
  cliente: z.string().optional(),
  buscar: z.string().trim().max(100).optional(),
});

const detailInclude = {
  customer: true,
  warehouse: true,
  priceList: { select: { id: true, name: true } },
  createdBy: { select: { name: true } },
  items: {
    orderBy: { id: "asc" },
    include: {
      variant: {
        select: {
          sku: true,
          size: true,
          color: true,
          product: { select: { id: true, reference: true, name: true } },
        },
      },
    },
  },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  /**
   * Precios del pedido con la lista del cliente. El precio por volumen se
   * decide por referencia: suma las prendas de todas sus tallas y colores
   * (una docena surtida de un jean paga el precio de docena).
   */
  async quote(input: OrderInput) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: input.customerId },
      include: { priceList: true },
    });
    if (!customer) throw new NotFoundException("El cliente no existe.");
    const variants = await this.prisma.variant.findMany({
      where: { id: { in: input.items.map((i) => i.variantId) } },
      include: {
        product: {
          select: {
            id: true,
            reference: true,
            name: true,
            active: true,
            priceTiers: { where: { priceListId: customer.priceListId } },
          },
        },
        stocks: { where: { warehouseId: input.warehouseId } },
      },
    });
    const byId = new Map(variants.map((v) => [v.id, v]));
    const perProduct = new Map<string, number>();
    for (const item of input.items) {
      const v = byId.get(item.variantId);
      if (!v || !v.active || !v.product.active)
        throw new BadRequestException(
          "Una de las prendas ya no está a la venta.",
        );
      perProduct.set(
        v.productId,
        (perProduct.get(v.productId) ?? 0) + item.quantity,
      );
    }

    const lines = input.items.map((item) => {
      const v = byId.get(item.variantId)!;
      const unitPrice = priceForQuantity(
        v.product.priceTiers,
        perProduct.get(v.productId)!,
      );
      if (unitPrice === null) {
        throw new BadRequestException(
          `${v.product.reference} no tiene precio en la lista «${customer.priceList.name}».`,
        );
      }
      const stock = v.stocks[0];
      return {
        variantId: v.id,
        sku: v.sku,
        label: `${v.product.reference} ${v.product.name} · ${v.color} · ${v.size}`,
        quantity: item.quantity,
        unitPrice,
        lineTotal: unitPrice * item.quantity,
        available: stock ? stock.onHand - stock.reserved : 0,
      };
    });
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const discountPct = input.discountPct ?? customer.discount;
    const discount = discountAmount(subtotal, discountPct);
    return {
      customer,
      priceList: customer.priceList,
      lines,
      subtotal,
      discountPct,
      discount,
      total: subtotal - discount,
    };
  }

  /**
   * Crea el pedido y compromete las prendas en la bodega, todo o nada.
   * Cada línea es una actualización condicional sobre la fila de stock
   * (`reserved + n` solo si `onHand - reserved >= n`): si dos pedidos piden
   * la misma última prenda a la vez, PostgreSQL hace esperar al segundo y
   * su condición ya no se cumple. Ese pedido se rechaza con 409 y no queda
   * nada a medias.
   */
  async create(userId: string | null, input: OrderInput, at?: Date) {
    const q = await this.quote(input);
    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          customerId: q.customer.id,
          warehouseId: input.warehouseId,
          priceListId: q.priceList.id,
          subtotal: q.subtotal,
          discountPct: q.discountPct,
          discount: q.discount,
          total: q.total,
          notes: input.notes,
          createdById: userId,
          createdAt: at,
          items: {
            create: q.lines.map((l) => ({
              variantId: l.variantId,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              lineTotal: l.lineTotal,
            })),
          },
        },
      });
      for (const line of sortLines(
        q.lines.map((l) => ({ ...l, warehouseId: input.warehouseId })),
      )) {
        await reserve(tx, line, line.quantity, line.sku);
      }
      const units = q.lines.reduce((s, l) => s + l.quantity, 0);
      await this.activity.log(tx, userId, {
        module: "SALES",
        action: "order.create",
        summary: `Creó el pedido ${orderCode(created.number)} de ${q.customer.name}: ${plural(units, "prenda", "prendas")} por ${soles(q.total)}`,
        entityId: created.id,
        at,
      });
      return created;
    });
    return this.detail(order.id);
  }

  /** Despacha: las prendas comprometidas salen de la bodega y se fija el costo. */
  async dispatch(userId: string | null, id: string, at?: Date) {
    const dispatchedAt = at ?? new Date();
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id, status: "PENDING" },
        data: { status: "DISPATCHED", dispatchedAt },
      });
      if (changed.count !== 1) throw await this.notPending(id);
      const order = await tx.order.findUniqueOrThrow({
        where: { id },
        include: {
          items: { include: { variant: { select: { avgCost: true } } } },
          customer: true,
        },
      });

      let costTotal = 0;
      for (const item of sortLines(
        order.items.map((i) => ({ ...i, warehouseId: order.warehouseId })),
      )) {
        const unitCost = num(item.variant.avgCost);
        costTotal += unitCost * item.quantity;
        const balance = await consumeReserved(tx, item, item.quantity);
        await tx.orderItem.update({
          where: { id: item.id },
          data: { unitCost },
        });
        await recordMovement(tx, {
          type: "SALE",
          variantId: item.variantId,
          warehouseId: order.warehouseId,
          quantity: -item.quantity,
          balanceAfter: balance,
          unitCost,
          orderId: order.id,
          note: `Pedido ${orderCode(order.number)} · ${order.customer.name}`,
          userId,
          at: dispatchedAt,
        });
      }
      await tx.order.update({
        where: { id },
        data: { costTotal: Math.round(costTotal) },
      });
      await this.activity.log(tx, userId, {
        module: "SALES",
        action: "order.dispatch",
        summary: `Despachó el pedido ${orderCode(order.number)} a ${order.customer.name}`,
        entityId: id,
        at: dispatchedAt,
      });
    });
    return this.detail(id);
  }

  /** Anula un pedido pendiente: las prendas vuelven a estar disponibles. */
  async cancel(userId: string | null, id: string, at?: Date) {
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id, status: "PENDING" },
        data: { status: "CANCELLED", cancelledAt: at ?? new Date() },
      });
      if (changed.count !== 1) throw await this.notPending(id);
      const order = await tx.order.findUniqueOrThrow({
        where: { id },
        include: { items: true },
      });
      for (const item of sortLines(
        order.items.map((i) => ({ ...i, warehouseId: order.warehouseId })),
      )) {
        await release(tx, item, item.quantity);
      }
      await this.activity.log(tx, userId, {
        module: "SALES",
        action: "order.cancel",
        summary: `Anuló el pedido ${orderCode(order.number)} y liberó sus prendas`,
        entityId: id,
        at,
      });
    });
    return this.detail(id);
  }

  async list(q: z.output<typeof orderListSchema>) {
    const where: Prisma.OrderWhereInput = {};
    if (q.estado) where.status = q.estado;
    if (q.cliente) where.customerId = q.cliente;
    if (q.desde || q.hasta) {
      const p = resolvePeriod(q);
      where.createdAt = { gte: p.from, lt: p.to };
    }
    if (q.buscar) {
      const n = Number(q.buscar.replace(/^P-?0*/i, ""));
      where.OR = [
        { customer: { name: { contains: q.buscar, mode: "insensitive" } } },
        ...(Number.isInteger(n) && n > 0 ? [{ number: n }] : []),
      ];
    }
    const [items, total, counts] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          customer: { select: { name: true, city: true } },
          warehouse: { select: { code: true } },
          items: { select: { quantity: true } },
        },
        orderBy: { number: "desc" },
        skip: (q.pagina - 1) * q.porPagina,
        take: q.porPagina,
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.groupBy({ by: ["status"], _count: true }),
    ]);
    return {
      ...page(
        items.map(({ items: lines, ...o }) => ({
          ...o,
          units: lines.reduce((s, l) => s + l.quantity, 0),
        })),
        total,
        q,
      ),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
    };
  }

  async detail(id: string) {
    const o = await this.prisma.order.findUnique({
      where: { id },
      include: detailInclude,
    });
    if (!o) throw new NotFoundException("El pedido no existe.");
    return {
      ...o,
      items: o.items.map((i) => ({
        ...i,
        unitCost: i.unitCost === null ? null : num(i.unitCost),
      })),
    };
  }

  private async notPending(id: string) {
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) return new NotFoundException("El pedido no existe.");
    return new ConflictException(
      o.status === "DISPATCHED"
        ? "El pedido ya fue despachado."
        : "El pedido está anulado.",
    );
  }
}
