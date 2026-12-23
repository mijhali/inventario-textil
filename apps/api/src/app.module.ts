import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { ScheduleModule } from "@nestjs/schedule";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { ActivityService } from "./activity/activity.service.js";
import { AdminController, AdminService } from "./admin/admin.controller.js";
import { AuthController, AuthService } from "./auth/auth.controller.js";
import { AuthGuard } from "./auth/auth.guard.js";
import { DemoGuard, DemoResetService } from "./demo/demo-reset.service.js";
import { HealthController } from "./health/health.controller.js";
import { InventoryController } from "./inventory/inventory.controller.js";
import { InventoryService } from "./inventory/inventory.service.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { ProductsController } from "./products/products.controller.js";
import { ProductsService } from "./products/products.service.js";
import { PurchasesController } from "./purchases/purchases.controller.js";
import { PurchasesService } from "./purchases/purchases.service.js";
import { ReportsController } from "./reports/reports.controller.js";
import { ReportsService } from "./reports/reports.service.js";
import { OrdersService } from "./sales/orders.service.js";
import { CustomersService, SalesController } from "./sales/sales.controller.js";

@Module({
  imports: [
    // El .env está en la raíz del monorepo; uno en apps/api tiene prioridad.
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env", "../../.env"],
    }),
    PrismaModule,
    ScheduleModule.forRoot(),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>("JWT_SECRET"),
        signOptions: { expiresIn: "12h" },
      }),
    }),
    // 300 peticiones por minuto por IP; el login tiene un límite menor.
    // En los tests no se limita.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 300 }],
      skipIf: () => process.env.NODE_ENV === "test",
      errorMessage:
        "Hiciste demasiados intentos. Espera un minuto y vuelve a probar.",
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    ProductsController,
    InventoryController,
    PurchasesController,
    SalesController,
    ReportsController,
    AdminController,
  ],
  providers: [
    // En orden: demo reiniciándose, límite de peticiones y sesión.
    { provide: APP_GUARD, useClass: DemoGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    ActivityService,
    AuthService,
    ProductsService,
    InventoryService,
    PurchasesService,
    OrdersService,
    CustomersService,
    ReportsService,
    AdminService,
    DemoResetService,
  ],
})
export class AppModule {}
