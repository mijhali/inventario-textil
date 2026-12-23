import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import type { Request } from "express";
import { limaToday } from "../common/period.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { DEMO_PASSWORD_DEFAULT } from "./catalog.js";
import { loadDemoData } from "./demo-data.js";
import { demoMode } from "./demo-mode.js";

const RESET_ACTION = "demo.reset";

/**
 * En la demo publicada (DEMO_MODE=true) los datos vuelven a los de ejemplo
 * cada madrugada: los reportes siempre muestran los últimos 120 días y se
 * borra lo que hayan cambiado las visitas. Al arrancar también los carga si
 * nunca se cargaron o si son de otro día: un servidor que estuvo dormido a
 * las 4:00 no corrió el reinicio.
 */
@Injectable()
export class DemoResetService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DemoResetService.name);
  private running: Promise<void> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** Mientras se recargan los datos, la API responde 503 (ver DemoGuard). */
  get busy() {
    return this.running !== null;
  }

  async onApplicationBootstrap() {
    if (!demoMode()) return;
    const last = await this.prisma.activityLog.findFirst({
      where: { action: RESET_ACTION },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (!last) await this.reset("primera carga al arrancar");
    else if (limaToday(last.createdAt) < limaToday())
      await this.reset("datos de otro día al arrancar");
  }

  // 4:00 a. m. en Lima, cuando casi nadie mira la demo.
  @Cron("0 4 * * *", { name: "demo-reset", timeZone: "America/Lima" })
  async nightly() {
    if (demoMode()) await this.reset("reinicio diario");
  }

  /** Recarga los datos de ejemplo. Si ya hay una recarga en curso, espera esa. */
  reset(reason: string) {
    this.running ??= this.load(reason).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async load(reason: string) {
    const started = Date.now();
    await loadDemoData(
      this.prisma,
      process.env.SEED_PASSWORD || DEMO_PASSWORD_DEFAULT,
    );
    // La marca de la última recarga: también se ve en el registro de actividad.
    await this.prisma.activityLog.create({
      data: {
        module: "ADMIN",
        action: RESET_ACTION,
        summary: `Los datos de ejemplo volvieron a cargarse (${reason})`,
      },
    });
    this.logger.log(
      `Datos de la demo cargados en ${((Date.now() - started) / 1000).toFixed(1)} s (${reason}).`,
    );
  }
}

/** Mientras se recargan los datos, todo menos /health responde 503. */
@Injectable()
export class DemoGuard implements CanActivate {
  constructor(private readonly demo: DemoResetService) {}

  canActivate(context: ExecutionContext) {
    const path = context.switchToHttp().getRequest<Request>().path;
    if (this.demo.busy && path !== "/health") {
      throw new ServiceUnavailableException(
        "La demo se está reiniciando con datos nuevos. Vuelve a intentarlo en un minuto.",
      );
    }
    return true;
  }
}
