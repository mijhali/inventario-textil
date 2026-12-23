import { hashPassword, verifyPassword } from "./password.js";

describe("contraseñas", () => {
  it("acepta la contraseña correcta y rechaza otra", async () => {
    const hash = await hashPassword("Telar-2026");
    expect(hash.startsWith("scrypt$")).toBe(true);
    await expect(verifyPassword("Telar-2026", hash)).resolves.toBe(true);
    await expect(verifyPassword("telar-2026", hash)).resolves.toBe(false);
  });

  it("la misma contraseña da hashes distintos (sal aleatoria)", async () => {
    expect(await hashPassword("igual")).not.toBe(await hashPassword("igual"));
  });

  it("rechaza un hash con formato desconocido", async () => {
    await expect(verifyPassword("x", "md5$abc")).resolves.toBe(false);
  });
});
