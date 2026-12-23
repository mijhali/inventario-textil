// Corre antes de cada archivo de tests e2e: usa la base de tests, nunca la
// del día a día. ConfigModule da prioridad a process.env sobre el .env.
import { config } from "dotenv";

config({ path: [".env", "../../.env"], quiet: true });
process.env.NODE_ENV = "test";
const url = process.env.DATABASE_URL_TEST;
if (!url) {
  throw new Error("Falta DATABASE_URL_TEST en el .env (ver .env.example).");
}
process.env.DATABASE_URL = url;
