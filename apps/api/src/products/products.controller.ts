import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
import { withCosts } from "../auth/costs.js";
import {
  addVariantsSchema,
  categorySchema,
  createProductSchema,
  pricesSchema,
  productListSchema,
  ProductsService,
  updateProductSchema,
  updateVariantSchema,
  variantSearchSchema,
} from "./products.service.js";

type In<T extends z.ZodType> = z.output<T>;

@Controller()
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get("categories")
  categories() {
    return this.products.categories();
  }

  @Post("categories")
  @Requires(["PRODUCTS", "EDIT"])
  createCategory(
    @CurrentUser() user: AuthUser,
    @Body({ schema: categorySchema }) body: In<typeof categorySchema>,
  ) {
    return this.products.createCategory(user.id, body.name);
  }

  @Get("products")
  @Requires(["PRODUCTS", "VIEW"])
  async list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: productListSchema }) q: In<typeof productListSchema>,
  ) {
    return withCosts(user, await this.products.list(q));
  }

  /** Buscador para los formularios: cualquiera que venda, compre o mueva stock. */
  @Get("variants/search")
  @Requires(
    ["PRODUCTS", "VIEW"],
    ["SALES", "VIEW"],
    ["PURCHASES", "VIEW"],
    ["INVENTORY", "VIEW"],
  )
  async search(
    @CurrentUser() user: AuthUser,
    @Query({ schema: variantSearchSchema }) q: In<typeof variantSearchSchema>,
  ) {
    return withCosts(user, await this.products.searchVariants(q));
  }

  @Get("products/:id")
  @Requires(["PRODUCTS", "VIEW"])
  async detail(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return withCosts(user, await this.products.detail(id));
  }

  @Post("products")
  @Requires(["PRODUCTS", "EDIT"])
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createProductSchema }) body: In<typeof createProductSchema>,
  ) {
    return this.products.create(user.id, body);
  }

  @Patch("products/:id")
  @Requires(["PRODUCTS", "EDIT"])
  update(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body({ schema: updateProductSchema }) body: In<typeof updateProductSchema>,
  ) {
    return this.products.update(user.id, id, body);
  }

  @Post("products/:id/variants")
  @Requires(["PRODUCTS", "EDIT"])
  addVariants(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body({ schema: addVariantsSchema }) body: In<typeof addVariantsSchema>,
  ) {
    return this.products.addVariants(user.id, id, body);
  }

  @Patch("variants/:id")
  @Requires(["PRODUCTS", "EDIT"], ["INVENTORY", "EDIT"])
  updateVariant(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body({ schema: updateVariantSchema }) body: In<typeof updateVariantSchema>,
  ) {
    return this.products.updateVariant(user.id, id, body);
  }

  /** Precios por volumen de la referencia en una lista. */
  @Put("products/:id/prices")
  @Requires(["SALES", "EDIT"], ["PRODUCTS", "EDIT"])
  setPrices(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body({ schema: pricesSchema }) body: In<typeof pricesSchema>,
  ) {
    return this.products.setPrices(user.id, id, body);
  }
}
