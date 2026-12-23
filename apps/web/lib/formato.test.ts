import { describe, expect, it } from "vitest";
import { aCentimos, aSoles, codigoPedido, plural } from "./formato";

describe("formatos", () => {
  it("convierte soles escritos a céntimos", () => {
    expect(aCentimos("45.5")).toBe(4550);
    expect(aCentimos("45,50")).toBe(4550);
    expect(aCentimos("0")).toBe(0);
    expect(aCentimos("")).toBeNull();
    expect(aCentimos("abc")).toBeNull();
    expect(aCentimos("-3")).toBeNull();
  });

  it("y de vuelta, con dos decimales", () => {
    expect(aSoles(4550)).toBe("45.50");
  });

  it("códigos y plurales", () => {
    expect(codigoPedido(7)).toBe("P-0007");
    expect(plural(1, "prenda", "prendas")).toBe("1 prenda");
    expect(plural(1200, "prenda", "prendas")).toBe("1,200 prendas");
  });
});
