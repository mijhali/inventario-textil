import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

// El .env vive en la raíz del monorepo; uno local en apps/api tiene prioridad.
config({ path: [".env", "../../.env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: env("DATABASE_URL") },
});
