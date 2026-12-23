import { allows, toPermissions } from "./permissions.js";

describe("permisos por módulo", () => {
  const bodega = toPermissions([
    { module: "INVENTORY", level: "EDIT" },
    { module: "PRODUCTS", level: "VIEW" },
  ]);

  it("EDIT incluye VIEW", () => {
    expect(allows(bodega, [{ module: "INVENTORY", level: "VIEW" }])).toBe(true);
    expect(allows(bodega, [{ module: "INVENTORY", level: "EDIT" }])).toBe(true);
  });

  it("VIEW no alcanza para editar", () => {
    expect(allows(bodega, [{ module: "PRODUCTS", level: "EDIT" }])).toBe(false);
  });

  it("un módulo sin permiso queda en NONE", () => {
    expect(bodega.ADMIN).toBe("NONE");
    expect(allows(bodega, [{ module: "SALES", level: "VIEW" }])).toBe(false);
  });

  it("basta con uno de los requisitos", () => {
    expect(
      allows(bodega, [
        { module: "PURCHASES", level: "EDIT" },
        { module: "INVENTORY", level: "EDIT" },
      ]),
    ).toBe(true);
  });
});
