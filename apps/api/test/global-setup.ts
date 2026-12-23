// Una vez antes de todos los tests e2e: aplica las migraciones en la base de
// tests y carga los datos de ejemplo (usuarios por rol, clientes, bodegas…).
import { execSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { DEMO_PASSWORD_DEFAULT } from "../src/demo/catalog.js";
import { loadDemoData } from "../src/demo/demo-data.js";
import { PrismaClient } from "../src/generated/prisma/client.js";

export default async function setup() {
  config({ path: [".env", "../../.env"], quiet: true });
  const url = process.env.DATABASE_URL_TEST;
  if (!url)
    throw new Error("Falta DATABASE_URL_TEST en el .env (ver .env.example).");
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "ignore",
  });
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  await loadDemoData(
    prisma,
    process.env.SEED_PASSWORD || DEMO_PASSWORD_DEFAULT,
  );
  await prisma.$disconnect();
}
