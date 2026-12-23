import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  type AuthRequest,
  type AuthUser,
  IS_PUBLIC,
  REQUIRES,
} from "./auth.decorators.js";
import {
  allows,
  MODULE_NAMES,
  type Requirement,
  toPermissions,
} from "./permissions.js";

export interface JwtPayload {
  sub: string;
}

/**
 * Guardia global: toda ruta exige sesión salvo las marcadas con @Public(), y
 * las que declaran @Requires() piden además ese permiso. El usuario y su rol
 * se leen de la base en cada petición: si se desactiva a alguien o se cambia
 * un rol, vale desde la siguiente petición.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const user = await this.userFromToken(request);
    if (!user) throw new UnauthorizedException("Inicia sesión para continuar.");
    request.user = user;

    const required = this.reflector.getAllAndOverride<Requirement[]>(
      REQUIRES,
      targets,
    );
    if (required?.length && !allows(user.permissions, required)) {
      const modulos = [...new Set(required.map((r) => MODULE_NAMES[r.module]))];
      throw new ForbiddenException(
        `Tu rol no tiene permiso para esto (${modulos.join(" o ")}).`,
      );
    }
    return true;
  }

  private async userFromToken(
    request: AuthRequest,
  ): Promise<AuthUser | undefined> {
    const [scheme, token] = request.headers.authorization?.split(" ") ?? [];
    if (scheme !== "Bearer" || !token) return undefined;

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException(
        "Tu sesión venció. Inicia sesión de nuevo.",
      );
    }
    return loadAuthUser(this.prisma, payload.sub);
  }
}

/** El usuario activo con su rol y permisos, o undefined. */
export async function loadAuthUser(
  prisma: PrismaService,
  id: string,
): Promise<AuthUser | undefined> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      active: true,
      role: {
        select: {
          id: true,
          name: true,
          permissions: { select: { module: true, level: true } },
        },
      },
    },
  });
  if (!user?.active) return undefined;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: { id: user.role.id, name: user.role.name },
    permissions: toPermissions(user.role.permissions),
  };
}
