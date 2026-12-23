import { ConflictException } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";

/** Si el error es un valor repetido en un campo único, responde 409. */
export function rethrowUnique(error: unknown, message: string): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    throw new ConflictException(message);
  }
  throw error;
}
