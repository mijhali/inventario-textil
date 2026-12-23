import { addDays, limaToday, resolvePeriod } from "./period.js";

describe("periodos en hora de Lima", () => {
  it("hoy en Lima, aunque en UTC ya sea mañana", () => {
    expect(limaToday(new Date("2026-12-24T03:00:00Z"))).toBe("2026-12-23");
  });

  it("incluye el día final completo", () => {
    const p = resolvePeriod({ desde: "2026-12-01", hasta: "2026-12-31" });
    expect(p.from.toISOString()).toBe("2026-12-01T05:00:00.000Z");
    expect(p.to.toISOString()).toBe("2027-01-01T05:00:00.000Z");
    expect(p.days).toBe(31);
  });

  it("sin fechas, los últimos días", () => {
    const p = resolvePeriod({ hasta: "2026-12-23" }, 30);
    expect(p.desde).toBe(addDays("2026-12-23", -29));
    expect(p.days).toBe(30);
  });
});
