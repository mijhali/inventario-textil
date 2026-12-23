import {
  Body,
  Controller,
  Get,
  HttpCode,
  Injectable,
  Post,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import { ActivityService } from "../activity/activity.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { type AuthUser, CurrentUser, Public } from "./auth.decorators.js";
import { type JwtPayload, loadAuthUser } from "./auth.guard.js";
import { hashPassword, verifyPassword } from "./password.js";

const loginSchema = z.object({
  email: z
    .string({ error: "Escribe tu correo." })
    .trim()
    .toLowerCase()
    .pipe(z.email("Escribe un correo válido.")),
  password: z
    .string({ error: "Escribe tu contraseña." })
    .min(1, "Escribe tu contraseña.")
    .max(200),
});

const INVALID = "Correo o contraseña incorrectos.";

@Injectable()
export class AuthService {
  // Se compara contra este hash cuando el correo no existe, para que la
  // respuesta tarde lo mismo y no delate qué correos están registrados.
  private readonly dummyHash = hashPassword("contraseña-que-no-existe");

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly activity: ActivityService,
  ) {}

  async login(email: string, password: string) {
    const found = await this.prisma.user.findUnique({ where: { email } });
    const valid = await verifyPassword(
      password,
      found?.passwordHash ?? (await this.dummyHash),
    );
    if (!found || !valid) throw new UnauthorizedException(INVALID);
    if (!found.active) {
      throw new UnauthorizedException(
        "Tu usuario está desactivado. Habla con administración.",
      );
    }
    const user = (await loadAuthUser(this.prisma, found.id))!;
    await this.activity.log(this.prisma, user.id, {
      module: "ADMIN",
      action: "login",
      summary: "Inició sesión",
    });
    const payload: JwtPayload = { sub: user.id };
    return { accessToken: await this.jwt.signAsync(payload), user };
  }
}

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Máximo 10 intentos por minuto desde la misma IP. */
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("login")
  @HttpCode(200)
  login(@Body({ schema: loginSchema }) body: z.output<typeof loginSchema>) {
    return this.auth.login(body.email, body.password);
  }

  @Get("me")
  me(@CurrentUser() user: AuthUser) {
    return user;
  }
}
