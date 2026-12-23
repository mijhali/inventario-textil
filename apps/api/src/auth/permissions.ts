import type { AccessLevel, Module } from "../generated/prisma/client.js";

export const MODULES = [
  "PRODUCTS",
  "INVENTORY",
  "PURCHASES",
  "SALES",
  "REPORTS",
  "ADMIN",
] as const satisfies readonly Module[];

export const MODULE_NAMES: Record<Module, string> = {
  PRODUCTS: "Productos",
  INVENTORY: "Inventario",
  PURCHASES: "Compras",
  SALES: "Ventas",
  REPORTS: "Reportes",
  ADMIN: "Administración",
};

/** Nivel de acceso de cada módulo. Un módulo que falta es NONE. */
export type Permissions = Partial<Record<Module, AccessLevel>>;

const RANK: Record<AccessLevel, number> = { NONE: 0, VIEW: 1, EDIT: 2 };

/** Un requisito: módulo y nivel mínimo. */
export interface Requirement {
  module: Module;
  level: Exclude<AccessLevel, "NONE">;
}

/**
 * ¿Alcanza alguno de los requisitos? Una ruta puede aceptar varios: por
 * ejemplo, recibir una compra lo hace Compras o Bodega (Inventario).
 */
export function allows(permissions: Permissions, anyOf: Requirement[]) {
  return anyOf.some(
    ({ module, level }) => RANK[permissions[module] ?? "NONE"] >= RANK[level],
  );
}

/** Convierte las filas de la base en un mapa con todos los módulos. */
export function toPermissions(
  rows: { module: Module; level: AccessLevel }[],
): Record<Module, AccessLevel> {
  const map = Object.fromEntries(MODULES.map((m) => [m, "NONE"])) as Record<
    Module,
    AccessLevel
  >;
  for (const row of rows) map[row.module] = row.level;
  return map;
}
