import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import type { z } from "zod";
import {
  type AuthUser,
  CurrentUser,
  Requires,
} from "../auth/auth.decorators.js";
import {
  type PurchaseInput,
  purchaseListSchema,
  purchaseSchema,
  PurchasesService,
  supplierSchema,
} from "./purchases.service.js";

@Controller()
export class PurchasesController {
  constructor(private readonly purchases: PurchasesService) {}

  @Get("suppliers")
  @Requires(["PURCHASES", "VIEW"])
  suppliers() {
    return this.purchases.suppliers();
  }

  @Post("suppliers")
  @Requires(["PURCHASES", "EDIT"])
  createSupplier(
    @CurrentUser() user: AuthUser,
    @Body({ schema: supplierSchema }) body: z.output<typeof supplierSchema>,
  ) {
    return this.purchases.saveSupplier(user.id, body);
  }

  @Put("suppliers/:id")
  @Requires(["PURCHASES", "EDIT"])
  updateSupplier(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body({ schema: supplierSchema }) body: z.output<typeof supplierSchema>,
  ) {
    return this.purchases.saveSupplier(user.id, body, id);
  }

  @Get("purchases")
  @Requires(["PURCHASES", "VIEW"], ["INVENTORY", "EDIT"])
  list(
    @Query({ schema: purchaseListSchema })
    q: z.output<typeof purchaseListSchema>,
  ) {
    return this.purchases.list(q);
  }

  @Get("purchases/:id")
  @Requires(["PURCHASES", "VIEW"], ["INVENTORY", "EDIT"])
  detail(@Param("id") id: string) {
    return this.purchases.detail(id);
  }

  @Post("purchases")
  @Requires(["PURCHASES", "EDIT"])
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: purchaseSchema }) body: PurchaseInput,
  ) {
    return this.purchases.create(user.id, body);
  }

  @Put("purchases/:id")
  @Requires(["PURCHASES", "EDIT"])
  update(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body({ schema: purchaseSchema }) body: PurchaseInput,
  ) {
    return this.purchases.update(user.id, id, body);
  }

  /** La recibe Compras o Bodega. */
  @Post("purchases/:id/receive")
  @HttpCode(200)
  @Requires(["PURCHASES", "EDIT"], ["INVENTORY", "EDIT"])
  receive(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.purchases.receive(user.id, id);
  }

  @Post("purchases/:id/cancel")
  @HttpCode(200)
  @Requires(["PURCHASES", "EDIT"])
  cancel(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.purchases.cancel(user.id, id);
  }
}
