import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { ActivityService } from "../activity/activity.service.js";
import { rethrowUnique } from "../common/errors.js";
import { num, plural, soles } from "../common/format.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { buildSku, sizeOrder } from "./sku.js";

const text = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max);
const list = (message: string) =>
  z
    .array(z.string().trim().min(1).max(30))
    .min(1, message)
    .max(20)
    .transform((xs) => [...new Set(xs)]);

export const categorySchema = z.object({
  name: text(60, "Escribe el nombre de la categoría."),
});

export const productListSchema = z.object({
  buscar: z.string().trim().max(100).optional(),
  categoria: z.string().optional(),
  estado: z.enum(["activos", "inactivos", "todos"]).default("activos"),
});

export const createProductSchema = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9-]{2,20}$/,
      "La referencia usa letras, números y guiones (2 a 20).",
    ),
  name: text(120, "Escribe el nombre."),
  description: z.string().trim().max(1000).default(""),
  categoryId: z.string().min(1, "Elige la categoría."),
  sizes: list("Agrega al menos una talla."),
  colors: list("Agrega al menos un color."),
  minStock: z.coerce.number().int().min(0).max(10_000).default(0),
});

export const updateProductSchema = z.object({
  name: text(120, "Escribe el nombre.").optional(),
  description: z.string().trim().max(1000).optional(),
  categoryId: z.string().min(1).optional(),
  active: z.boolean().optional(),
});

export const addVariantsSchema = z.object({
  sizes: list("Agrega al menos una talla."),
  colors: list("Agrega al menos un color."),
  minStock: z.coerce.number().int().min(0).max(10_000).default(0),
});

export const updateVariantSchema = z.object({
  minStock: z.coerce.number().int().min(0).max(10_000).optional(),
  active: z.boolean().optional(),
});

export const pricesSchema = z.object({
  priceListId: z.string().min(1),
  tiers: z
    .array(
      z.object({
        minQty: z.coerce.number().int().min(1).max(100_000),
        price: z.coerce
          .number()
          .int("El precio va en céntimos.")
          .min(1, "El precio debe ser mayor que 0.")
          .max(10_000_000),
      }),
    )
    .max(10)
    .refine(
      (t) => new Set(t.map((x) => x.minQty)).size === t.length,
      "Hay dos tramos con la misma cantidad mínima.",
    )
    .refine(
      (t) => t.length === 0 || t.some((x) => x.minQty === 1),
      "El primer tramo debe empezar en 1 prenda.",
    ),
});

export const variantSearchSchema = z.object({
  buscar: z.string().trim().max(100).default(""),
  bodega: z.string().optional(),
  producto: z.string().optional(),
});

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  categories() {
    return this.prisma.category.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { products: true } } },
    });
  }

  async createCategory(userId: string, name: string) {
    try {
      const c = await this.prisma.category.create({ data: { name } });
      await this.activity.log(this.prisma, userId, {
        module: "PRODUCTS",
        action: "category.create",
        summary: `Creó la categoría «${name}»`,
        entityId: c.id,
      });
      return c;
    } catch (e) {
      rethrowUnique(e, "Ya existe una categoría con ese nombre.");
    }
  }

  async list(q: z.output<typeof productListSchema>) {
    const where: Prisma.ProductWhereInput = {};
    if (q.estado !== "todos") where.active = q.estado === "activos";
    if (q.categoria) where.categoryId = q.categoria;
    if (q.buscar) {
      where.OR = [
        { name: { contains: q.buscar, mode: "insensitive" } },
        { reference: { contains: q.buscar, mode: "insensitive" } },
        {
          variants: {
            some: { sku: { contains: q.buscar, mode: "insensitive" } },
          },
        },
      ];
    }
    const products = await this.prisma.product.findMany({
      where,
      orderBy: { reference: "asc" },
      include: {
        category: true,
        variants: {
          where: { active: true },
          select: {
            color: true,
            size: true,
            avgCost: true,
            stocks: { select: { onHand: true, reserved: true } },
          },
        },
        priceTiers: {
          where: { minQty: 1 },
          select: {
            price: true,
            priceList: { select: { id: true, name: true } },
          },
        },
      },
    });
    return products.map((p) => {
      const onHand = p.variants.reduce(
        (s, v) => s + v.stocks.reduce((a, x) => a + x.onHand, 0),
        0,
      );
      const reserved = p.variants.reduce(
        (s, v) => s + v.stocks.reduce((a, x) => a + x.reserved, 0),
        0,
      );
      const value = p.variants.reduce(
        (s, v) =>
          s + num(v.avgCost) * v.stocks.reduce((a, x) => a + x.onHand, 0),
        0,
      );
      return {
        id: p.id,
        reference: p.reference,
        name: p.name,
        active: p.active,
        category: p.category,
        variantCount: p.variants.length,
        colors: [...new Set(p.variants.map((v) => v.color))],
        sizes: [...new Set(p.variants.map((v) => v.size))],
        onHand,
        available: onHand - reserved,
        avgCost: onHand ? Math.round(value / onHand) : 0,
        basePrices: p.priceTiers.map((t) => ({
          priceListId: t.priceList.id,
          name: t.priceList.name,
          price: t.price,
        })),
      };
    });
  }

  async detail(id: string) {
    const p = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        variants: {
          orderBy: [{ color: "asc" }, { sizeOrder: "asc" }],
          include: {
            stocks: { include: { warehouse: { select: { code: true } } } },
          },
        },
        priceTiers: { orderBy: { minQty: "asc" } },
      },
    });
    if (!p) throw new NotFoundException("La referencia no existe.");
    const priceLists = await this.prisma.priceList.findMany({
      orderBy: { name: "asc" },
    });
    return {
      ...p,
      priceTiers: undefined,
      variants: p.variants.map((v) => ({
        ...v,
        avgCost: num(v.avgCost),
        onHand: v.stocks.reduce((s, x) => s + x.onHand, 0),
        reserved: v.stocks.reduce((s, x) => s + x.reserved, 0),
      })),
      prices: priceLists.map((l) => ({
        priceListId: l.id,
        name: l.name,
        tiers: p.priceTiers
          .filter((t) => t.priceListId === l.id)
          .map((t) => ({ minQty: t.minQty, price: t.price })),
      })),
    };
  }

  async create(
    userId: string | null,
    input: z.output<typeof createProductSchema>,
  ) {
    try {
      const product = await this.prisma.$transaction(async (tx) => {
        const p = await tx.product.create({
          data: {
            reference: input.reference,
            name: input.name,
            description: input.description,
            categoryId: input.categoryId,
          },
        });
        await tx.variant.createMany({
          data: this.combos(p.id, p.reference, input),
        });
        await this.activity.log(tx, userId, {
          module: "PRODUCTS",
          action: "product.create",
          summary: `Creó la referencia ${p.reference} «${p.name}» con ${plural(input.sizes.length * input.colors.length, "variante", "variantes")}`,
          entityId: p.id,
        });
        return p;
      });
      return this.detail(product.id);
    } catch (e) {
      rethrowUnique(e, "Ya existe una referencia o un SKU con ese código.");
    }
  }

  async update(
    userId: string,
    id: string,
    input: z.output<typeof updateProductSchema>,
  ) {
    await this.exists(id);
    const p = await this.prisma.product.update({ where: { id }, data: input });
    const what =
      input.active === false
        ? "Desactivó"
        : input.active === true
          ? "Activó"
          : "Editó";
    await this.activity.log(this.prisma, userId, {
      module: "PRODUCTS",
      action: "product.update",
      summary: `${what} la referencia ${p.reference}`,
      entityId: id,
    });
    return this.detail(id);
  }

  /** Agrega las combinaciones de talla y color que falten. */
  async addVariants(
    userId: string,
    id: string,
    input: z.output<typeof addVariantsSchema>,
  ) {
    const p = await this.exists(id);
    const existing = await this.prisma.variant.findMany({
      where: { productId: id },
      select: { size: true, color: true },
    });
    const have = new Set(existing.map((v) => `${v.size}|${v.color}`));
    const data = this.combos(id, p.reference, input).filter(
      (v) => !have.has(`${v.size}|${v.color}`),
    );
    if (data.length === 0)
      throw new BadRequestException("Esas tallas y colores ya existen.");
    try {
      await this.prisma.variant.createMany({ data });
    } catch (e) {
      rethrowUnique(e, "Uno de los SKU ya existe en otra referencia.");
    }
    await this.activity.log(this.prisma, userId, {
      module: "PRODUCTS",
      action: "variant.create",
      summary: `Agregó ${plural(data.length, "variante", "variantes")} a ${p.reference}`,
      entityId: id,
    });
    return this.detail(id);
  }

  async updateVariant(
    userId: string,
    id: string,
    input: z.output<typeof updateVariantSchema>,
  ) {
    const v = await this.prisma.variant.findUnique({ where: { id } });
    if (!v) throw new NotFoundException("La variante no existe.");
    await this.prisma.variant.update({ where: { id }, data: input });
    const cambios = [
      input.minStock !== undefined && `mínimo ${input.minStock}`,
      input.active !== undefined && (input.active ? "activa" : "inactiva"),
    ].filter(Boolean);
    await this.activity.log(this.prisma, userId, {
      module: "PRODUCTS",
      action: "variant.update",
      summary: `Cambió ${v.sku}: ${cambios.join(", ")}`,
      entityId: id,
    });
    return this.detail(v.productId);
  }

  /** Reemplaza los tramos de precio de la referencia en una lista. */
  async setPrices(
    userId: string,
    id: string,
    input: z.output<typeof pricesSchema>,
  ) {
    const p = await this.exists(id);
    const list = await this.prisma.priceList.findUnique({
      where: { id: input.priceListId },
    });
    if (!list) throw new NotFoundException("La lista de precios no existe.");
    await this.prisma.$transaction(async (tx) => {
      await tx.priceTier.deleteMany({
        where: { productId: id, priceListId: list.id },
      });
      await tx.priceTier.createMany({
        data: input.tiers.map((t) => ({
          ...t,
          productId: id,
          priceListId: list.id,
        })),
      });
      const base = input.tiers.find((t) => t.minQty === 1);
      await this.activity.log(tx, userId, {
        module: "SALES",
        action: "prices.update",
        summary: `Cambió los precios de ${p.reference} en «${list.name}»${base ? ` (desde ${soles(base.price)})` : " (sin precio)"}`,
        entityId: id,
      });
    });
    return this.detail(id);
  }

  /** Buscador de prendas para los formularios de pedidos, compras e inventario. */
  async searchVariants(q: z.output<typeof variantSearchSchema>) {
    const where: Prisma.VariantWhereInput = {
      active: true,
      product: { active: true },
    };
    if (q.producto) where.productId = q.producto;
    const words = q.buscar.split(/\s+/).filter(Boolean);
    if (words.length) {
      where.AND = words.map((w) => ({
        OR: [
          { sku: { contains: w, mode: "insensitive" } },
          { color: { contains: w, mode: "insensitive" } },
          { size: { equals: w, mode: "insensitive" } },
          { product: { name: { contains: w, mode: "insensitive" } } },
          { product: { reference: { contains: w, mode: "insensitive" } } },
        ],
      }));
    }
    const variants = await this.prisma.variant.findMany({
      where,
      include: {
        product: { select: { id: true, reference: true, name: true } },
        stocks: true,
      },
      orderBy: [
        { product: { reference: "asc" } },
        { color: "asc" },
        { sizeOrder: "asc" },
      ],
      take: 60,
    });
    return variants.map((v) => {
      const scoped = q.bodega
        ? v.stocks.filter((s) => s.warehouseId === q.bodega)
        : v.stocks;
      const onHand = scoped.reduce((s, x) => s + x.onHand, 0);
      const reserved = scoped.reduce((s, x) => s + x.reserved, 0);
      return {
        id: v.id,
        sku: v.sku,
        size: v.size,
        color: v.color,
        product: v.product,
        avgCost: num(v.avgCost),
        onHand,
        available: onHand - reserved,
      };
    });
  }

  private combos(
    productId: string,
    reference: string,
    input: { sizes: string[]; colors: string[]; minStock: number },
  ) {
    return input.colors.flatMap((color) =>
      input.sizes.map((size) => ({
        productId,
        size,
        color,
        sizeOrder: sizeOrder(size),
        sku: buildSku(reference, color, size),
        minStock: input.minStock,
      })),
    );
  }

  private async exists(id: string) {
    const p = await this.prisma.product.findUnique({ where: { id } });
    if (!p) throw new NotFoundException("La referencia no existe.");
    return p;
  }
}
