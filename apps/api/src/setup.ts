import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { z } from "zod";
import { webOrigins } from "./common/web-origins.js";

// Mensajes de validación en español cuando un campo no trae uno propio.
z.config(z.locales.es());

/** Configuración común de la app: la usan main.ts y los tests e2e. */
export function configureApp<T extends INestApplication>(app: T) {
  const config = app.get(ConfigService);

  // Detrás del proxy del hosting, la IP real llega en X-Forwarded-For
  // (la usa el límite de peticiones).
  (app as unknown as NestExpressApplication).set("trust proxy", 1);

  // Valida @Body, @Query y @Param que declaran { schema } con zod.
  app.useGlobalPipes(new StandardSchemaValidationPipe());

  // Solo la web puede llamar a la API desde el navegador.
  app.enableCors({
    origin: webOrigins(config.get<string>("WEB_URL")),
    exposedHeaders: ["Content-Disposition"],
  });
  app.enableShutdownHooks();
  return app;
}
