import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    // Varias conexiones a la vez (10 por defecto): los pedidos simultáneos
    // corren en paralelo y la base decide con bloqueos de fila.
    const max = Number(config.get<string>("DATABASE_POOL_MAX")) || undefined;
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>("DATABASE_URL"),
        max,
      }),
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
