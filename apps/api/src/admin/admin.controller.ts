import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import { ActivityService } from "../activity/activity.service.js";
import { protectDemoRole, protectDemoUser } from "../demo/demo-mode.js";
import {
  type AuthUser,
  CurrentUser,
  Requires,
} from "../auth/auth.decorators.js";
import { hashPassword } from "../auth/password.js";
import { MODULE_NAMES, MODULES, toPermissions } from "../auth/permissions.js";
import { rethrowUnique } from "../common/errors.js";
import { page, pageSchema } from "../common/pagination.js";
import { periodSchema, resolvePeriod } from "../common/period.js";
import type { Module, Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

const password = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres.")
  .max(200);

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre.").max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Escribe un correo válido.")),
  roleId: z.string().min(1, "Elige el rol."),
  password,
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  roleId: z.string().min(1).optional(),
  active: z.boolean().optional(),
  password: password.optional(),
});

const level = z.enum(["NONE", "VIEW", "EDIT"]);
export const roleSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del rol.").max(40),
  description: z.string().trim().max(200).default(""),
  permissions: z.object(
    Object.fromEntries(MODULES.map((m) => [m, level])) as Record<
      Module,
      typeof level
    >,
  ),
});

export const activityQuerySchema = pageSchema.merge(periodSchema).extend({
  usuario: z.string().optional(),
  modulo: z.enum(MODULES).optional(),
});

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  async users() {
    const users = await this.prisma.user.findMany({
      orderBy: [{ active: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        createdAt: true,
        role: { select: { id: true, name: true } },
        activities: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { createdAt: true },
        },
      },
    });
    return users.map(({ activities, ...u }) => ({
      ...u,
      lastActivity: activities[0]?.createdAt ?? null,
    }));
  }

  async createUser(actor: AuthUser, input: z.output<typeof createUserSchema>) {
    await this.role(input.roleId);
    try {
      const u = await this.prisma.user.create({
        data: {
          name: input.name,
          email: input.email,
          roleId: input.roleId,
          passwordHash: await hashPassword(input.password),
        },
        include: { role: true },
      });
      await this.activity.log(this.prisma, actor.id, {
        module: "ADMIN",
        action: "user.create",
        summary: `Creó el usuario ${u.name} (${u.role.name})`,
        entityId: u.id,
      });
      return { id: u.id };
    } catch (e) {
      rethrowUnique(e, "Ya hay un usuario con ese correo.");
    }
  }

  async updateUser(
    actor: AuthUser,
    id: string,
    input: z.output<typeof updateUserSchema>,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { role: true },
    });
    if (!user) throw new NotFoundException("El usuario no existe.");
    protectDemoUser(user.email);
    if (
      id === actor.id &&
      (input.active === false || (input.roleId && input.roleId !== user.roleId))
    ) {
      throw new BadRequestException(
        "No puedes desactivarte ni cambiar tu propio rol.",
      );
    }
    if (input.roleId) await this.role(input.roleId);
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        name: input.name,
        roleId: input.roleId,
        active: input.active,
        passwordHash: input.password
          ? await hashPassword(input.password)
          : undefined,
      },
      include: { role: true },
    });
    const cambios = [
      input.name && input.name !== user.name && "nombre",
      input.roleId &&
        input.roleId !== user.roleId &&
        `rol a ${updated.role.name}`,
      input.active === false && user.active && "lo desactivó",
      input.active === true && !user.active && "lo activó",
      input.password && "contraseña",
    ].filter(Boolean);
    await this.activity.log(this.prisma, actor.id, {
      module: "ADMIN",
      action: "user.update",
      summary: `Cambió el usuario ${updated.name}: ${cambios.join(", ") || "sin cambios"}`,
      entityId: id,
    });
    return { id };
  }

  async roles() {
    const roles = await this.prisma.role.findMany({
      orderBy: { name: "asc" },
      include: { permissions: true, _count: { select: { users: true } } },
    });
    return {
      modules: MODULES.map((m) => ({ id: m, name: MODULE_NAMES[m] })),
      roles: roles.map(({ permissions, _count, ...r }) => ({
        ...r,
        users: _count.users,
        permissions: toPermissions(permissions),
      })),
    };
  }

  async saveRole(
    actor: AuthUser,
    input: z.output<typeof roleSchema>,
    id?: string,
  ) {
    if (id) {
      const role = await this.role(id);
      protectDemoRole(role.name);
      // El rol de sistema siempre conserva Administración: así nunca queda
      // el sistema sin nadie que pueda dar permisos.
      if (role.system && input.permissions.ADMIN !== "EDIT") {
        throw new ConflictException(
          "El rol Administración siempre conserva el permiso de administración.",
        );
      }
    }
    try {
      const saved = await this.prisma.$transaction(async (tx) => {
        const r = id
          ? await tx.role.update({
              where: { id },
              data: { name: input.name, description: input.description },
            })
          : await tx.role.create({
              data: { name: input.name, description: input.description },
            });
        await tx.rolePermission.deleteMany({ where: { roleId: r.id } });
        await tx.rolePermission.createMany({
          data: MODULES.map((m) => ({
            roleId: r.id,
            module: m,
            level: input.permissions[m],
          })),
        });
        const resumen = MODULES.filter(
          (m) => input.permissions[m] !== "NONE",
        ).map(
          (m) =>
            `${MODULE_NAMES[m]} ${input.permissions[m] === "EDIT" ? "edita" : "ve"}`,
        );
        await this.activity.log(tx, actor.id, {
          module: "ADMIN",
          action: id ? "role.update" : "role.create",
          summary: `${id ? "Cambió" : "Creó"} el rol ${r.name}: ${resumen.join(", ") || "sin acceso"}`,
          entityId: r.id,
        });
        return r;
      });
      return { id: saved.id };
    } catch (e) {
      rethrowUnique(e, "Ya existe un rol con ese nombre.");
    }
  }

  async deleteRole(actor: AuthUser, id: string) {
    const role = await this.role(id);
    protectDemoRole(role.name);
    if (role.system)
      throw new ConflictException("El rol de sistema no se puede borrar.");
    const users = await this.prisma.user.count({ where: { roleId: id } });
    if (users)
      throw new ConflictException(
        `El rol tiene ${users} usuario(s). Cámbialos de rol antes de borrarlo.`,
      );
    await this.prisma.role.delete({ where: { id } });
    await this.activity.log(this.prisma, actor.id, {
      module: "ADMIN",
      action: "role.delete",
      summary: `Borró el rol ${role.name}`,
    });
  }

  async activityLog(q: z.output<typeof activityQuerySchema>) {
    const where: Prisma.ActivityLogWhereInput = {};
    if (q.usuario) where.userId = q.usuario;
    if (q.modulo) where.module = q.modulo;
    if (q.desde || q.hasta) {
      const p = resolvePeriod(q);
      where.createdAt = { gte: p.from, lt: p.to };
    }
    const [items, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        include: {
          user: { select: { name: true, role: { select: { name: true } } } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (q.pagina - 1) * q.porPagina,
        take: q.porPagina,
      }),
      this.prisma.activityLog.count({ where }),
    ]);
    return page(items, total, q);
  }

  private async role(id: string) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role) throw new NotFoundException("El rol no existe.");
    return role;
  }
}

@Controller("admin")
@Requires(["ADMIN", "EDIT"])
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get("users")
  users() {
    return this.admin.users();
  }

  @Post("users")
  createUser(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createUserSchema }) body: z.output<typeof createUserSchema>,
  ) {
    return this.admin.createUser(user, body);
  }

  @Patch("users/:id")
  updateUser(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body({ schema: updateUserSchema }) body: z.output<typeof updateUserSchema>,
  ) {
    return this.admin.updateUser(user, id, body);
  }

  @Get("roles")
  roles() {
    return this.admin.roles();
  }

  @Post("roles")
  createRole(
    @CurrentUser() user: AuthUser,
    @Body({ schema: roleSchema }) body: z.output<typeof roleSchema>,
  ) {
    return this.admin.saveRole(user, body);
  }

  @Put("roles/:id")
  updateRole(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body({ schema: roleSchema }) body: z.output<typeof roleSchema>,
  ) {
    return this.admin.saveRole(user, body, id);
  }

  @Delete("roles/:id")
  @HttpCode(204)
  deleteRole(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.admin.deleteRole(user, id);
  }

  /** El registro de actividad se puede consultar con solo ver Administración. */
  @Get("activity")
  @Requires(["ADMIN", "VIEW"])
  activity(
    @Query({ schema: activityQuerySchema })
    q: z.output<typeof activityQuerySchema>,
  ) {
    return this.admin.activityLog(q);
  }
}
