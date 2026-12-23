import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ErrorApi, pedir } from "@/lib/api";
import type { Modulo, Nivel, Usuario } from "./tipos";

// La sesión es el token de la API en una cookie que el navegador no puede
// leer (httpOnly). Las páginas y acciones llaman a la API desde el servidor
// de Next con ese token.

export const COOKIE_SESION = "telar_sesion";
/** Igual que la duración del token en la API. */
export const DURACION_SESION = 12 * 60 * 60;

export async function leerToken() {
  return (await cookies()).get(COOKIE_SESION)?.value;
}

/** Llama a la API con la sesión. Sin sesión o vencida, manda a entrar. */
export async function api<T>(ruta: string, init?: RequestInit): Promise<T> {
  const token = await leerToken();
  if (!token) redirect("/entrar");
  try {
    return await pedir<T>(ruta, {
      ...init,
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, ...init?.headers },
    });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 401) {
      redirect("/entrar?vencida=1");
    }
    throw error;
  }
}

/** Quién usa el sistema. Se pide una vez por visita aunque lo usen varias partes. */
export const usuarioActual = cache(() => api<Usuario>("/auth/me"));

const RANGO: Record<Nivel, number> = { NONE: 0, VIEW: 1, EDIT: 2 };

export function puede(
  usuario: Usuario,
  modulo: Modulo,
  nivel: Exclude<Nivel, "NONE"> = "VIEW",
) {
  return RANGO[usuario.permissions[modulo]] >= RANGO[nivel];
}

/** Para las páginas: sin permiso, muestra la pantalla de acceso denegado. */
export async function exigir(
  ...requisitos: [Modulo, Exclude<Nivel, "NONE">][]
) {
  const usuario = await usuarioActual();
  if (!requisitos.some(([m, n]) => puede(usuario, m, n)))
    redirect("/sin-permiso");
  return usuario;
}

/** Arma ?a=1&b=2 sin los valores vacíos. */
export function consulta(
  params: Record<string, string | number | undefined | null>,
) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}
