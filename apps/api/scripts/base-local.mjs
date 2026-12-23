// PostgreSQL real en local, sin instalar nada: npm descarga los binarios
// (paquete embedded-postgres) y los datos quedan en apps/api/.postgres.
//
// Se usa un PostgreSQL de verdad, y no PGlite, porque la prueba de
// concurrencia necesita varias conexiones a la vez con bloqueos de fila.
//
//   node scripts/base-local.mjs        → enciende la base (queda en segundo plano)
//   node scripts/base-local.mjs stop   → la apaga
//
// Se arranca con pg_ctl: en Windows, PostgreSQL se niega a correr con una
// cuenta de administrador y pg_ctl le quita esos permisos al lanzarlo.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const PORT = Number(process.env.LOCAL_DB_PORT ?? 54330);
const dataDir = path.join(import.meta.dirname, "..", ".postgres");
const logFile = path.join(dataDir, "..", ".postgres-log.txt");
const BASES = ["telar", "telar_test"];

const plataforma = { win32: "windows", darwin: "darwin", linux: "linux" }[
  process.platform
];
const { pg_ctl } = await import(
  `@embedded-postgres/${plataforma}-${process.arch}`
);

const ctl = (...args) =>
  execFileSync(pg_ctl, ["-D", dataDir, ...args], { stdio: "pipe" }).toString();

const encendida = () => {
  try {
    ctl("status");
    return true;
  } catch {
    return false;
  }
};

if (process.argv[2] === "stop") {
  if (encendida()) ctl("-m", "fast", "-w", "stop");
  console.log("Base local apagada.");
  process.exit(0);
}

if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
  console.log("Creando la base local por primera vez…");
  mkdirSync(dataDir, { recursive: true });
  await new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "postgres",
    port: PORT,
    persistent: true,
    onLog: () => {},
  }).initialise();
}

if (!encendida()) {
  // Sin tuberías: el servidor hereda las salidas y pg_ctl no terminaría.
  const r = spawnSync(
    pg_ctl,
    ["-D", dataDir, "-l", logFile, "-o", `-p ${PORT}`, "-w", "start"],
    { stdio: "ignore" },
  );
  if (r.status !== 0) {
    console.error(`No se pudo encender la base. Revisa ${logFile}`);
    process.exit(1);
  }
}

const cliente = new pg.Client({
  connectionString: `postgresql://postgres:postgres@localhost:${PORT}/postgres`,
});
await cliente.connect();
for (const nombre of BASES) {
  const { rowCount } = await cliente.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [nombre],
  );
  if (!rowCount) {
    await cliente.query(`CREATE DATABASE "${nombre}"`);
    console.log(`Base «${nombre}» creada.`);
  }
}
await cliente.end();

console.log(`
PostgreSQL local encendido en el puerto ${PORT} (sigue en segundo plano).
  DATABASE_URL="postgresql://postgres:postgres@localhost:${PORT}/telar"
  DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:${PORT}/telar_test"
Para apagarlo: npm run db:stop`);
