import type { Prisma, PrismaClient } from "../generated/prisma/client.js";

/** El cliente normal o el de una transacción: las consultas sirven para los dos. */
export type Db = PrismaClient | Prisma.TransactionClient;

/** Un cliente que puede abrir transacciones (el normal, no el de una transacción). */
export type Root = PrismaClient;
