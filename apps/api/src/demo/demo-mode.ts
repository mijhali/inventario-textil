import { ForbiddenException } from "@nestjs/common";
import { DEMO_ROLES, DEMO_USERS } from "./catalog.js";

/**
 * Demo pública (DEMO_MODE=true): los datos vuelven a los de ejemplo cada
 * día y los usuarios y roles de prueba no se pueden cambiar, para que
 * cualquier visita pueda entrar con los botones de la pantalla de inicio.
 */
export const demoMode = () => process.env.DEMO_MODE === "true";

const DEMO_EMAILS = new Set<string>(DEMO_USERS.map((u) => u.email));
const DEMO_ROLE_NAMES = new Set<string>(DEMO_ROLES.map((r) => r.name));

export function protectDemoUser(email: string) {
  if (demoMode() && DEMO_EMAILS.has(email)) {
    throw new ForbiddenException(
      "En la demo, los usuarios de prueba no se pueden cambiar, así todos pueden entrar. Crea un usuario nuevo para probar.",
    );
  }
}

export function protectDemoRole(name: string) {
  if (demoMode() && DEMO_ROLE_NAMES.has(name)) {
    throw new ForbiddenException(
      "En la demo, los roles de prueba no se pueden cambiar. Crea un rol nuevo para probar los permisos.",
    );
  }
}
