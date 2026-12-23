// Carga los datos de ejemplo: npm run db:seed (desde la raíz).
import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { DEMO_PASSWORD_DEFAULT } from "../src/demo/catalog.js";
import { loadDemoData } from "../src/demo/demo-data.js";
import { PrismaClient } from "../src/generated/prisma/client.js";

config({ path: [".env", "../../.env"], quiet: true });

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const started = Date.now();
await loadDemoData(prisma, process.env.SEED_PASSWORD || DEMO_PASSWORD_DEFAULT);
const [variants, orders, purchases, movements] = await Promise.all([
  prisma.variant.count(),
  prisma.order.count(),
  prisma.purchase.count(),
  prisma.stockMovement.count(),
]);
console.log(
  `Datos de ejemplo cargados en ${((Date.now() - started) / 1000).toFixed(1)} s: ` +
    `${variants} variantes, ${purchases} compras, ${orders} pedidos y ${movements} movimientos.`,
);
console.log(
  "Usuarios: admin, gerencia, compras, ventas y bodega @telarindigo.pe (ver README).",
);
await prisma.$disconnect();
