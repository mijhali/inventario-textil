import type { AuthUser } from "./auth.decorators.js";
import { allows } from "./permissions.js";

/**
 * Los costos (costo promedio, costo de cada movimiento, valor del
 * inventario) son información de Compras y de Gerencia. Ventas y otros roles
 * ven el stock, pero no lo que costó.
 */
export function seesCosts(user: AuthUser) {
  return allows(user.permissions, [
    { module: "PURCHASES", level: "VIEW" },
    { module: "REPORTS", level: "VIEW" },
  ]);
}

const COST_KEYS = new Set(["avgCost", "unitCost", "costTotal"]);

function scrub(data: unknown, parent?: string): unknown {
  if (Array.isArray(data)) return data.map((x) => scrub(x));
  // Solo objetos planos: fechas, decimales y demás se devuelven tal cual.
  if (
    data === null ||
    typeof data !== "object" ||
    Object.getPrototypeOf(data) !== Object.prototype
  )
    return data;
  return Object.fromEntries(
    Object.entries(data).map(([k, v]) => [
      k,
      COST_KEYS.has(k) || (parent === "totals" && k === "value")
        ? null
        : scrub(v, k),
    ]),
  );
}

/** Quita los costos de una respuesta si el usuario no debe verlos: se envían como null. */
export function withCosts<T>(user: AuthUser, data: T): T {
  return seesCosts(user) ? data : (scrub(data) as T);
}
