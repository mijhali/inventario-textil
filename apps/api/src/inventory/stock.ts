import { ConflictException } from "@nestjs/common";
import type { MovementType, Prisma } from "../generated/prisma/client.js";

// Operaciones de existencias. Todas corren dentro de una transacción y cada
// una es UNA sentencia UPDATE condicional: PostgreSQL bloquea la fila, y si
// otra transacción la cambió mientras tanto, vuelve a evaluar la condición
// con el valor nuevo. Así dos pedidos simultáneos nunca comprometen la misma
// última prenda: el segundo espera al primero y luego ve que ya no alcanza.
//
// Para evitar bloqueos cruzados (deadlocks), quien toque varias filas debe
// hacerlo siempre en el mismo orden: ver sortLines().

type Tx = Prisma.TransactionClient;

export interface StockKey {
  variantId: string;
  warehouseId: string;
}

interface StockRow {
  onHand: number;
  reserved: number;
}

/** El error que ve la persona: qué prenda no alcanza y cuánto hay. */
export class NotEnoughStock extends ConflictException {
  constructor(
    readonly variantId: string,
    readonly available: number,
    label?: string,
  ) {
    super({
      message: `No hay suficiente stock${label ? ` de ${label}` : ""}: quedan ${available} disponibles.`,
      code: "SIN_STOCK",
      variantId,
      available,
    });
  }
}

/** Ordena por variante y bodega: el orden fijo de los bloqueos. */
export function sortLines<T extends StockKey>(lines: T[]) {
  return [...lines].sort(
    (a, b) =>
      a.variantId.localeCompare(b.variantId) ||
      a.warehouseId.localeCompare(b.warehouseId),
  );
}

async function availableNow(tx: Tx, key: StockKey) {
  const rows = await tx.$queryRaw<StockRow[]>`
    SELECT "onHand", "reserved" FROM "Stock"
    WHERE "variantId" = ${key.variantId} AND "warehouseId" = ${key.warehouseId}`;
  return rows[0] ? rows[0].onHand - rows[0].reserved : 0;
}

/** Suma existencias (crea la fila si no existía). Devuelve la nueva existencia. */
export async function addStock(tx: Tx, key: StockKey, quantity: number) {
  const [row] = await tx.$queryRaw<StockRow[]>`
    INSERT INTO "Stock" ("variantId", "warehouseId", "onHand", "reserved", "updatedAt")
    VALUES (${key.variantId}, ${key.warehouseId}, ${quantity}, 0, now())
    ON CONFLICT ("variantId", "warehouseId")
    DO UPDATE SET "onHand" = "Stock"."onHand" + EXCLUDED."onHand", "updatedAt" = now()
    RETURNING "onHand", "reserved"`;
  return row.onHand;
}

/**
 * Saca prendas disponibles (no comprometidas). Si no alcanzan, NotEnoughStock.
 * Devuelve la nueva existencia.
 */
export async function takeAvailable(
  tx: Tx,
  key: StockKey,
  quantity: number,
  label?: string,
) {
  const rows = await tx.$queryRaw<StockRow[]>`
    UPDATE "Stock" SET "onHand" = "onHand" - ${quantity}, "updatedAt" = now()
    WHERE "variantId" = ${key.variantId} AND "warehouseId" = ${key.warehouseId}
      AND "onHand" - "reserved" >= ${quantity}
    RETURNING "onHand", "reserved"`;
  if (!rows[0]) {
    throw new NotEnoughStock(key.variantId, await availableNow(tx, key), label);
  }
  return rows[0].onHand;
}

/** Compromete prendas para un pedido pendiente. Si no alcanzan, NotEnoughStock. */
export async function reserve(
  tx: Tx,
  key: StockKey,
  quantity: number,
  label?: string,
) {
  const rows = await tx.$queryRaw<StockRow[]>`
    UPDATE "Stock" SET "reserved" = "reserved" + ${quantity}, "updatedAt" = now()
    WHERE "variantId" = ${key.variantId} AND "warehouseId" = ${key.warehouseId}
      AND "onHand" - "reserved" >= ${quantity}
    RETURNING "onHand", "reserved"`;
  if (!rows[0]) {
    throw new NotEnoughStock(key.variantId, await availableNow(tx, key), label);
  }
}

/** Libera lo comprometido (pedido cancelado). */
export async function release(tx: Tx, key: StockKey, quantity: number) {
  const updated = await tx.$executeRaw`
    UPDATE "Stock" SET "reserved" = "reserved" - ${quantity}, "updatedAt" = now()
    WHERE "variantId" = ${key.variantId} AND "warehouseId" = ${key.warehouseId}
      AND "reserved" >= ${quantity}`;
  if (updated !== 1) {
    throw new ConflictException("Las prendas comprometidas no cuadran.");
  }
}

/** Despacha lo comprometido: sale de la bodega. Devuelve la nueva existencia. */
export async function consumeReserved(tx: Tx, key: StockKey, quantity: number) {
  const rows = await tx.$queryRaw<StockRow[]>`
    UPDATE "Stock"
    SET "onHand" = "onHand" - ${quantity}, "reserved" = "reserved" - ${quantity},
        "updatedAt" = now()
    WHERE "variantId" = ${key.variantId} AND "warehouseId" = ${key.warehouseId}
      AND "reserved" >= ${quantity} AND "onHand" >= ${quantity}
    RETURNING "onHand", "reserved"`;
  if (!rows[0]) {
    throw new ConflictException("Las prendas comprometidas no cuadran.");
  }
  return rows[0].onHand;
}

/**
 * Ajuste por conteo físico: deja la existencia en `counted`. Bloquea la fila
 * para leer y escribir sin que nadie cambie el valor en medio. No puede quedar
 * por debajo de lo comprometido en pedidos.
 * Devuelve la diferencia aplicada (con signo).
 */
export async function setCounted(
  tx: Tx,
  key: StockKey,
  counted: number,
  label?: string,
) {
  // Crea la fila en 0 si no existía, para poder bloquearla.
  await tx.$executeRaw`
    INSERT INTO "Stock" ("variantId", "warehouseId", "onHand", "reserved", "updatedAt")
    VALUES (${key.variantId}, ${key.warehouseId}, 0, 0, now())
    ON CONFLICT DO NOTHING`;
  const [row] = await tx.$queryRaw<StockRow[]>`
    SELECT "onHand", "reserved" FROM "Stock"
    WHERE "variantId" = ${key.variantId} AND "warehouseId" = ${key.warehouseId}
    FOR UPDATE`;
  if (counted < row.reserved) {
    throw new ConflictException(
      `No se puede dejar ${label ?? "la variante"} en ${counted}: hay ${row.reserved} comprometidas en pedidos pendientes.`,
    );
  }
  await tx.$executeRaw`
    UPDATE "Stock" SET "onHand" = ${counted}, "updatedAt" = now()
    WHERE "variantId" = ${key.variantId} AND "warehouseId" = ${key.warehouseId}`;
  return counted - row.onHand;
}

export interface MovementData extends StockKey {
  type: MovementType;
  quantity: number;
  balanceAfter: number;
  unitCost: number;
  note?: string;
  transferId?: string;
  purchaseId?: string;
  orderId?: string;
  userId: string | null;
  at?: Date;
}

/** Deja el movimiento en el historial. */
export async function recordMovement(tx: Tx, data: MovementData) {
  const { at, ...rest } = data;
  await tx.stockMovement.create({
    data: { ...rest, note: rest.note ?? "", createdAt: at },
  });
}

/**
 * Bloquea las variantes (en orden) y devuelve su costo promedio y existencia
 * total. Lo usan las compras para recalcular el costo sin que dos
 * recepciones simultáneas se pisen.
 */
export async function lockVariants(tx: Tx, variantIds: string[]) {
  const ids = [...new Set(variantIds)].sort();
  const rows = await tx.$queryRaw<
    { id: string; avgCost: string; total: number }[]
  >`
    SELECT v."id", v."avgCost"::text AS "avgCost",
      COALESCE((SELECT SUM(s."onHand") FROM "Stock" s WHERE s."variantId" = v."id"), 0)::int AS "total"
    FROM "Variant" v
    WHERE v."id" = ANY(${ids})
    ORDER BY v."id"
    FOR UPDATE OF v`;
  return new Map(
    rows.map((r) => [r.id, { avgCost: Number(r.avgCost), total: r.total }]),
  );
}
