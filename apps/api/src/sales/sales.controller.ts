import {
  Body,
  Controller,
  Get,
  HttpCode,
  Injectable,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import { ActivityService } from "../activity/activity.service.js";
import {
  type AuthUser,
  CurrentUser,
  Requires,
} from "../auth/auth.decorators.js";
import { withCosts } from "../auth/costs.js";
import { rethrowUnique } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  MAX_DISCOUNT,
  type OrderInput,
  orderListSchema,
  orderSchema,
  OrdersService,
} from "./orders.service.js";

const opt = (max: number) => z.string().trim().max(max).default("");

export const customerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Escribe el nombre o la razón social.")
    .max(120),
  document: z
    .string()
    .trim()
    .regex(
      /^(\d{8}|\d{11})$/,
      "Escribe un DNI (8 dígitos) o RUC (11 dígitos).",
    ),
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
  priceListId: z.string().min(1, "Elige la lista de precios."),
  discount: z.coerce
    .number()
    .int()
    .min(0)
    .max(MAX_DISCOUNT, `El descuento máximo es ${MAX_DISCOUNT} %.`)
    .default(0),
});

export const priceListSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre de la lista.").max(60),
  description: opt(200),
});

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  async list() {
    const rows = await this.prisma.customer.findMany({
      orderBy: { name: "asc" },
      include: {
        priceList: { select: { id: true, name: true } },
        orders: {
          where: { status: { not: "CANCELLED" } },
          select: { total: true, status: true, createdAt: true },
        },
      },
    });
    return rows.map(({ orders, ...c }) => ({
      ...c,
      orderCount: orders.length,
      pendingCount: orders.filter((o) => o.status === "PENDING").length,
      salesTotal: orders
        .filter((o) => o.status === "DISPATCHED")
        .reduce((s, o) => s + o.total, 0),
      lastOrder:
        orders
          .map((o) => o.createdAt)
          .sort((a, b) => +a - +b)
          .at(-1) ?? null,
    }));
  }

  async save(
    userId: string,
    input: z.output<typeof customerSchema>,
    id?: string,
  ) {
    try {
      const c = id
        ? await this.prisma.customer.update({ where: { id }, data: input })
        : await this.prisma.customer.create({ data: input });
      await this.activity.log(this.prisma, userId, {
        module: "SALES",
        action: id ? "customer.update" : "customer.create",
        summary: `${id ? "Editó" : "Registró"} el cliente ${c.name}`,
        entityId: c.id,
      });
      return c;
    } catch (e) {
      rethrowUnique(e, "Ya hay un cliente con ese documento.");
    }
  }

  async priceLists() {
    const lists = await this.prisma.priceList.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: { select: { customers: true } },
        tiers: {
          include: {
            product: { select: { id: true, reference: true, name: true } },
          },
          orderBy: { minQty: "asc" },
        },
      },
    });
    return lists.map(({ tiers, ...l }) => {
      const byProduct = new Map<
        string,
        {
          product: (typeof tiers)[number]["product"];
          tiers: { minQty: number; price: number }[];
        }
      >();
      for (const t of tiers) {
        const entry = byProduct.get(t.productId) ?? {
          product: t.product,
          tiers: [],
        };
        entry.tiers.push({ minQty: t.minQty, price: t.price });
        byProduct.set(t.productId, entry);
      }
      return {
        ...l,
        products: [...byProduct.values()].sort((a, b) =>
          a.product.reference.localeCompare(b.product.reference),
        ),
      };
    });
  }

  async savePriceList(
    userId: string,
    input: z.output<typeof priceListSchema>,
    id?: string,
  ) {
    try {
      const l = id
        ? await this.prisma.priceList.update({ where: { id }, data: input })
        : await this.prisma.priceList.create({ data: input });
      await this.activity.log(this.prisma, userId, {
        module: "SALES",
        action: id ? "pricelist.update" : "pricelist.create",
        summary: `${id ? "Editó" : "Creó"} la lista de precios «${l.name}»`,
        entityId: l.id,
      });
      return l;
    } catch (e) {
      rethrowUnique(e, "Ya existe una lista con ese nombre.");
    }
  }

  async exists(id: string) {
    if (!(await this.prisma.customer.findUnique({ where: { id } })))
      throw new NotFoundException("El cliente no existe.");
  }
}

@Controller()
export class SalesController {
  constructor(
    private readonly orders: OrdersService,
    private readonly customers: CustomersService,
  ) {}

  // ---------- Clientes y listas ----------

  @Get("customers")
  @Requires(["SALES", "VIEW"])
  listCustomers() {
    return this.customers.list();
  }

  @Post("customers")
  @Requires(["SALES", "EDIT"])
  createCustomer(
    @CurrentUser() user: AuthUser,
    @Body({ schema: customerSchema }) body: z.output<typeof customerSchema>,
  ) {
    return this.customers.save(user.id, body);
  }

  @Put("customers/:id")
  @Requires(["SALES", "EDIT"])
  async updateCustomer(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body({ schema: customerSchema }) body: z.output<typeof customerSchema>,
  ) {
    await this.customers.exists(id);
    return this.customers.save(user.id, body, id);
  }

  @Get("price-lists")
  @Requires(["SALES", "VIEW"], ["PRODUCTS", "VIEW"])
  priceLists() {
    return this.customers.priceLists();
  }

  @Post("price-lists")
  @Requires(["SALES", "EDIT"])
  createPriceList(
    @CurrentUser() user: AuthUser,
    @Body({ schema: priceListSchema }) body: z.output<typeof priceListSchema>,
  ) {
    return this.customers.savePriceList(user.id, body);
  }

  @Put("price-lists/:id")
  @Requires(["SALES", "EDIT"])
  updatePriceList(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body({ schema: priceListSchema }) body: z.output<typeof priceListSchema>,
  ) {
    return this.customers.savePriceList(user.id, body, id);
  }

  // ---------- Pedidos ----------

  @Get("orders")
  @Requires(["SALES", "VIEW"], ["INVENTORY", "VIEW"])
  async list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: orderListSchema }) q: z.output<typeof orderListSchema>,
  ) {
    return withCosts(user, await this.orders.list(q));
  }

  @Get("orders/:id")
  @Requires(["SALES", "VIEW"], ["INVENTORY", "VIEW"])
  async detail(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return withCosts(user, await this.orders.detail(id));
  }

  /** Calcula precios y descuentos sin guardar nada (vista previa del formulario). */
  @Post("orders/quote")
  @HttpCode(200)
  @Requires(["SALES", "EDIT"])
  quote(@Body({ schema: orderSchema }) body: OrderInput) {
    return this.orders.quote(body);
  }

  @Post("orders")
  @Requires(["SALES", "EDIT"])
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: orderSchema }) body: OrderInput,
  ) {
    return this.orders.create(user.id, body);
  }

  /** Despacha Ventas o Bodega. */
  @Post("orders/:id/dispatch")
  @HttpCode(200)
  @Requires(["SALES", "EDIT"], ["INVENTORY", "EDIT"])
  async dispatch(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return withCosts(user, await this.orders.dispatch(user.id, id));
  }

  @Post("orders/:id/cancel")
  @HttpCode(200)
  @Requires(["SALES", "EDIT"])
  cancel(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.orders.cancel(user.id, id);
  }
}
