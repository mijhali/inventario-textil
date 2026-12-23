import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import type { Request } from "express";
import type { AccessLevel, Module } from "../generated/prisma/client.js";
import type { Requirement } from "./permissions.js";

/** Quién hizo la petición, con los permisos de su rol. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: { id: string; name: string };
  permissions: Record<Module, AccessLevel>;
}

export type AuthRequest = Request & { user?: AuthUser };

export const IS_PUBLIC = "isPublic";
export const REQUIRES = "requires";

/** La ruta no exige iniciar sesión. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Permiso que pide la ruta (o todo el controlador). Con varios, basta uno:
 * `@Requires(["PURCHASES", "EDIT"], ["INVENTORY", "EDIT"])`.
 */
export const Requires = (...anyOf: [Module, Exclude<AccessLevel, "NONE">][]) =>
  SetMetadata(
    REQUIRES,
    anyOf.map(([module, level]): Requirement => ({ module, level })),
  );

/** El usuario de la petición. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthRequest>().user,
);
