import { buildSku, colorCode, sizeOrder } from "./sku.js";

describe("SKU", () => {
  it("arma el código con referencia, color y talla", () => {
    expect(buildSku("JN-501", "Azul oscuro", "32")).toBe("JN501-AZO-32");
    expect(buildSku("PL-210", "Negro", "M")).toBe("PL210-NEG-M");
  });

  it("ignora tildes en el color", () => {
    expect(colorCode("Índigo clásico")).toBe("INC");
    expect(colorCode("Celeste nevado")).toBe("CEN");
  });
});

describe("orden de tallas", () => {
  it("ordena tallas numéricas y de letras", () => {
    const tallas = ["XL", "30", "M", "28", "S", "34"];
    const orden = [...tallas].sort((a, b) => sizeOrder(a) - sizeOrder(b));
    expect(orden).toEqual(["28", "30", "34", "S", "M", "XL"]);
  });
});
