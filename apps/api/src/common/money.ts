// Cálculos de precios y costos. Funciones puras: se prueban sin base de datos.
// Todo en céntimos de sol. Los costos pueden tener decimales (4 en la base).

export interface Tier {
  minQty: number;
  price: number;
}

/**
 * Precio por volumen: el del tramo más alto que alcanza la cantidad.
 * Con tramos 1 → S/ 45, 12 → S/ 42 y 50 → S/ 39, 20 prendas cuestan S/ 42.
 * Devuelve null si ningún tramo aplica (la referencia no tiene precio).
 */
export function priceForQuantity(tiers: Tier[], quantity: number) {
  let best: Tier | null = null;
  for (const tier of tiers) {
    if (tier.minQty <= quantity && (!best || tier.minQty > best.minQty)) {
      best = tier;
    }
  }
  return best?.price ?? null;
}

/** Descuento en % redondeado al céntimo. */
export function discountAmount(subtotal: number, percent: number) {
  return Math.round((subtotal * percent) / 100);
}

export interface CostLine {
  quantity: number;
  unitCost: number;
}

/**
 * Costo puesto en bodega de cada línea de una compra: su precio más la parte
 * de los gastos adicionales (flete, estiba…) que le toca según su valor.
 * Una línea que vale el 30 % de la compra carga el 30 % de los gastos.
 */
export function landedCosts(lines: CostLine[], expenses: number) {
  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitCost, 0);
  return lines.map((line) => {
    if (subtotal === 0 || line.quantity === 0) return line.unitCost;
    const share = (line.quantity * line.unitCost) / subtotal;
    return round4(line.unitCost + (expenses * share) / line.quantity);
  });
}

/**
 * Costo promedio ponderado después de una entrada:
 * (existencia × costo actual + entrada × costo de la entrada) / total.
 * Si no había existencia (o era negativa), manda el costo de la entrada.
 */
export function weightedAverage(
  currentQty: number,
  currentCost: number,
  incomingQty: number,
  incomingCost: number,
) {
  if (incomingQty <= 0) return currentCost;
  if (currentQty <= 0) return round4(incomingCost);
  return round4(
    (currentQty * currentCost + incomingQty * incomingCost) /
      (currentQty + incomingQty),
  );
}

/** Redondea a 4 decimales, como guarda la base. */
export function round4(n: number) {
  return Math.round(n * 10_000) / 10_000;
}

/** Margen en % sobre la venta; 0 si no hubo venta. */
export function marginPercent(revenue: number, cost: number) {
  return revenue > 0 ? round4(((revenue - cost) / revenue) * 100) : 0;
}
