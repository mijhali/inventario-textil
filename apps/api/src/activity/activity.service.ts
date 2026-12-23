import { Injectable } from "@nestjs/common";
import type { Module } from "../generated/prisma/client.js";
import type { Db } from "../prisma/db.js";

export interface ActivityEntry {
  module: Module;
  /** Clave corta: "purchase.receive", "order.create"… */
  action: string;
  /** Texto para personas: "Recibió la compra C-0012 (48 prendas)". */
  summary: string;
  entityId?: string;
  at?: Date;
}

/**
 * Registro de actividad. Se escribe dentro de la misma transacción que el
 * cambio: si el cambio falla, tampoco queda el registro.
 */
@Injectable()
export class ActivityService {
  async log(db: Db, userId: string | null, entry: ActivityEntry) {
    await db.activityLog.create({
      data: {
        userId,
        module: entry.module,
        action: entry.action,
        summary: entry.summary,
        entityId: entry.entityId,
        createdAt: entry.at,
      },
    });
  }
}
