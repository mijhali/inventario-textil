import {
  discountAmount,
  landedCosts,
  marginPercent,
  priceForQuantity,
  weightedAverage,
} from "./money.js";

describe("precio por volumen", () => {
  const tramos = [
    { minQty: 1, price: 4500 },
    { minQty: 12, price: 4200 },
    { minQty: 50, price: 3900 },
  ];

  it("usa el tramo más alto que alcanza la cantidad", () => {
    expect(priceForQuantity(tramos, 1)).toBe(4500);
    expect(priceForQuantity(tramos, 11)).toBe(4500);
    expect(priceForQuantity(tramos, 12)).toBe(4200);
    expect(priceForQuantity(tramos, 49)).toBe(4200);
    expect(priceForQuantity(tramos, 300)).toBe(3900);
  });

  it("no depende del orden de los tramos", () => {
    expect(priceForQuantity([...tramos].reverse(), 20)).toBe(4200);
  });

  it("sin tramo que aplique, no hay precio", () => {
    expect(priceForQuantity([{ minQty: 6, price: 4000 }], 3)).toBeNull();
    expect(priceForQuantity([], 3)).toBeNull();
  });
});

describe("descuento", () => {
  it("redondea al céntimo", () => {
    expect(discountAmount(10_000, 5)).toBe(500);
    expect(discountAmount(3333, 10)).toBe(333);
    expect(discountAmount(10_000, 0)).toBe(0);
  });
});

describe("costo puesto en bodega", () => {
  it("reparte el flete según el valor de cada línea", () => {
    // 10 jeans a S/ 30 (S/ 300) y 10 polos a S/ 10 (S/ 100): S/ 40 de flete.
    // Los jeans cargan S/ 30 (S/ 3 c/u) y los polos S/ 10 (S/ 1 c/u).
    const costos = landedCosts(
      [
        { quantity: 10, unitCost: 3000 },
        { quantity: 10, unitCost: 1000 },
      ],
      4000,
    );
    expect(costos).toEqual([3300, 1100]);
  });

  it("sin gastos, el costo es el precio de compra", () => {
    expect(landedCosts([{ quantity: 5, unitCost: 2500 }], 0)).toEqual([2500]);
  });

  it("guarda decimales cuando el reparto no es exacto", () => {
    const [costo] = landedCosts([{ quantity: 3, unitCost: 1000 }], 100);
    expect(costo).toBeCloseTo(1033.3333, 4);
  });
});

describe("costo promedio ponderado", () => {
  it("pondera la existencia actual con la entrada", () => {
    // 10 a S/ 30 y llegan 30 a S/ 34: (300 + 1020) / 40 = S/ 33.
    expect(weightedAverage(10, 3000, 30, 3400)).toBe(3300);
  });

  it("sin existencia previa, manda el costo de la entrada", () => {
    expect(weightedAverage(0, 0, 12, 2750)).toBe(2750);
    expect(weightedAverage(-2, 3000, 12, 2750)).toBe(2750);
  });

  it("una entrada vacía no cambia el costo", () => {
    expect(weightedAverage(10, 3000, 0, 9999)).toBe(3000);
  });
});

describe("margen", () => {
  it("es la ganancia sobre la venta", () => {
    expect(marginPercent(10_000, 6000)).toBe(40);
    expect(marginPercent(0, 500)).toBe(0);
  });
});
