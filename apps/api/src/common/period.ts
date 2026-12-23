import { z } from "zod";

// Lima está en UTC-5 todo el año (sin horario de verano).
const LIMA_OFFSET = "-05:00";

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener el formato AAAA-MM-DD.");

/** ?desde=2026-10-01&hasta=2026-12-31 (días de Lima, ambos incluidos). */
export const periodSchema = z.object({
  desde: day.optional(),
  hasta: day.optional(),
});
export type PeriodQuery = z.output<typeof periodSchema>;

/** Hoy en Lima, como "AAAA-MM-DD". */
export function limaToday(now = new Date()) {
  return new Date(now.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
}

export function addDays(dayStr: string, days: number) {
  const d = new Date(`${dayStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Rango de fechas real a partir de los días de Lima. Sin fechas, los
 * últimos `defaultDays` días hasta hoy.
 */
export function resolvePeriod(query: PeriodQuery, defaultDays = 90) {
  const hasta = query.hasta ?? limaToday();
  const desde = query.desde ?? addDays(hasta, -(defaultDays - 1));
  const from = new Date(`${desde}T00:00:00${LIMA_OFFSET}`);
  const to = new Date(`${addDays(hasta, 1)}T00:00:00${LIMA_OFFSET}`);
  const days = Math.max(
    1,
    Math.round((to.getTime() - from.getTime()) / 86_400_000),
  );
  return { desde, hasta, from, to, days };
}
