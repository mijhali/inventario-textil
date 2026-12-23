import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import type { z } from "zod";
import {
  type AuthUser,
  CurrentUser,
  Requires,
} from "../auth/auth.decorators.js";
import { withCosts } from "../auth/costs.js";
import {
  InventoryService,
  movementsQuerySchema,
  type Operation,
  operationSchema,
  stockQuerySchema,
} from "./inventory.service.js";

@Controller()
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  /** Las bodegas las necesitan casi todas las pantallas. */
  @Get("warehouses")
  warehouses() {
    return this.inventory.warehouses();
  }

  @Get("inventory/stock")
  @Requires(["INVENTORY", "VIEW"], ["SALES", "VIEW"], ["PURCHASES", "VIEW"])
  async stock(
    @CurrentUser() user: AuthUser,
    @Query({ schema: stockQuerySchema }) q: z.output<typeof stockQuerySchema>,
  ) {
    return withCosts(user, await this.inventory.stock(q));
  }

  @Get("inventory/alerts")
  @Requires(["INVENTORY", "VIEW"], ["PURCHASES", "VIEW"])
  alerts() {
    return this.inventory.alerts();
  }

  @Get("inventory/movements")
  @Requires(["INVENTORY", "VIEW"])
  async movements(
    @CurrentUser() user: AuthUser,
    @Query({ schema: movementsQuerySchema })
    q: z.output<typeof movementsQuerySchema>,
  ) {
    return withCosts(user, await this.inventory.movements(q));
  }

  /** Entrada, salida, ajuste por conteo o traslado entre bodegas. */
  @Post("inventory/operations")
  @Requires(["INVENTORY", "EDIT"])
  operate(
    @CurrentUser() user: AuthUser,
    @Body({ schema: operationSchema }) body: Operation,
  ) {
    return this.inventory.operate(user.id, body);
  }
}
