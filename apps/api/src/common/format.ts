/** 12 → "C-0012" (compras) / "P-0012" (pedidos). */
export const purchaseCode = (n: number) => `C-${String(n).padStart(4, "0")}`;
export const orderCode = (n: number) => `P-${String(n).padStart(4, "0")}`;

/** Decimal de Prisma (o null) a número. */
export const num = (value: { toString(): string } | null | undefined) =>
  value == null ? 0 : Number(value.toString());

/** 4550 → "S/ 45.50", para textos del registro de actividad. */
export const soles = (centimos: number) =>
  `S/ ${(centimos / 100).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;
