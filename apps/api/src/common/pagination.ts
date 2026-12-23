import { z } from "zod";

export const pageSchema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(200).default(25),
});

export const skipTake = (q: { pagina: number; porPagina: number }) => ({
  skip: (q.pagina - 1) * q.porPagina,
  take: q.porPagina,
});

export const page = <T>(
  items: T[],
  total: number,
  q: { pagina: number; porPagina: number },
) => ({
  items,
  total,
  pagina: q.pagina,
  paginas: Math.max(1, Math.ceil(total / q.porPagina)),
});
