"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { ErrorApi, pedir } from "@/lib/api";
import { api, COOKIE_SESION, DURACION_SESION } from "@/lib/sesion";
import type {
  Cotizacion,
  Modulo,
  Nivel,
  PrendaBuscada,
  Resultado,
  Tramo,
  Usuario,
} from "@/lib/tipos";

/** Llama a la API, vuelve a pintar la página y devuelve el error legible. */
async function ejecutar<T>(
  accion: () => Promise<T>,
  mensaje?: string,
): Promise<Resultado<T>> {
  try {
    const datos = await accion();
    refresh();
    return { ok: true, datos, mensaje };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ErrorApi) return { ok: false, error: error.message };
    return {
      ok: false,
      error: "Algo salió mal. Inténtalo de nuevo en un momento.",
    };
  }
}

/** Como ejecutar, pero sin repintar: para consultas desde formularios. */
async function consultar<T>(accion: () => Promise<T>): Promise<Resultado<T>> {
  try {
    return { ok: true, datos: await accion() };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ErrorApi) return { ok: false, error: error.message };
    return {
      ok: false,
      error: "Algo salió mal. Inténtalo de nuevo en un momento.",
    };
  }
}

const json = (cuerpo: unknown) => JSON.stringify(cuerpo);
const POST = (cuerpo?: unknown): RequestInit => ({
  method: "POST",
  body: cuerpo === undefined ? undefined : json(cuerpo),
});
const PUT = (cuerpo: unknown): RequestInit => ({
  method: "PUT",
  body: json(cuerpo),
});
const PATCH = (cuerpo: unknown): RequestInit => ({
  method: "PATCH",
  body: json(cuerpo),
});

// ---------- Sesión ----------

/**
 * El navegador inicia sesión directo con la API (así el límite de intentos
 * cuenta por persona) y entrega aquí el token, que queda en una cookie httpOnly.
 */
export async function abrirSesion(
  token: string,
  volver?: string,
): Promise<Resultado> {
  try {
    await pedir<Usuario>("/auth/me", {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return {
      ok: false,
      error: "No pudimos iniciar la sesión. Inténtalo de nuevo.",
    };
  }
  (await cookies()).set(COOKIE_SESION, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACION_SESION,
  });
  // Solo se vuelve a páginas propias, nunca a otra dirección.
  redirect(volver?.startsWith("/") && !volver.startsWith("//") ? volver : "/");
}

export async function cerrarSesion() {
  (await cookies()).delete(COOKIE_SESION);
  redirect("/entrar");
}

// ---------- Buscador de prendas ----------

export async function buscarPrendas(buscar: string, bodega?: string) {
  const q = new URLSearchParams({ buscar });
  if (bodega) q.set("bodega", bodega);
  return consultar(() => api<PrendaBuscada[]>(`/variants/search?${q}`));
}

// ---------- Productos ----------

export interface DatosProducto {
  reference: string;
  name: string;
  description: string;
  categoryId: string;
  sizes: string[];
  colors: string[];
  minStock: number;
}

export async function crearProducto(datos: DatosProducto) {
  const r = await ejecutar(() => api<{ id: string }>("/products", POST(datos)));
  if (!r.ok) return r;
  redirect(`/productos/${r.datos.id}?nuevo=1`);
}

export async function crearCategoria(name: string) {
  return ejecutar(
    () => api<{ id: string; name: string }>("/categories", POST({ name })),
    `Categoría «${name}» creada.`,
  );
}

export async function guardarProducto(
  id: string,
  datos: {
    name?: string;
    description?: string;
    categoryId?: string;
    active?: boolean;
  },
  mensaje = "Cambios guardados.",
) {
  return ejecutar(() => api(`/products/${id}`, PATCH(datos)), mensaje);
}

export async function agregarVariantes(
  id: string,
  datos: { sizes: string[]; colors: string[]; minStock: number },
) {
  return ejecutar(
    () => api(`/products/${id}/variants`, POST(datos)),
    "Variantes agregadas.",
  );
}

export async function guardarVariante(
  id: string,
  datos: { minStock?: number; active?: boolean },
  mensaje = "Variante guardada.",
) {
  return ejecutar(() => api(`/variants/${id}`, PATCH(datos)), mensaje);
}

export async function guardarPrecios(
  productoId: string,
  priceListId: string,
  tiers: Tramo[],
) {
  return ejecutar(
    () => api(`/products/${productoId}/prices`, PUT({ priceListId, tiers })),
    "Precios guardados.",
  );
}

// ---------- Inventario ----------

export interface DatosOperacion {
  type: "ENTRY" | "EXIT" | "ADJUSTMENT" | "TRANSFER";
  warehouseId: string;
  toWarehouseId?: string;
  note: string;
  items: { variantId: string; quantity: number }[];
}

export async function registrarOperacion(datos: DatosOperacion) {
  const r = await ejecutar(() =>
    api<{ units: number; variants: number }>(
      "/inventory/operations",
      POST(datos),
    ),
  );
  if (!r.ok) return r;
  redirect("/inventario/movimientos?registrado=1");
}

// ---------- Compras ----------

export interface DatosCompra {
  supplierId: string;
  warehouseId: string;
  invoice: string;
  notes: string;
  items: { variantId: string; quantity: number; unitCost: number }[];
  expenses: { concept: string; amount: number }[];
}

export async function crearCompra(datos: DatosCompra) {
  const r = await ejecutar(() =>
    api<{ id: string }>("/purchases", POST(datos)),
  );
  if (!r.ok) return r;
  redirect(`/compras/${r.datos.id}?nueva=1`);
}

export async function recibirCompra(id: string) {
  return ejecutar(
    () => api(`/purchases/${id}/receive`, POST()),
    "Compra recibida: el stock y el costo promedio se actualizaron.",
  );
}

export async function anularCompra(id: string) {
  return ejecutar(
    () => api(`/purchases/${id}/cancel`, POST()),
    "Compra anulada.",
  );
}

export interface DatosProveedor {
  name: string;
  ruc: string;
  contact: string;
  phone: string;
  email: string;
  city: string;
}

export async function guardarProveedor(datos: DatosProveedor, id?: string) {
  return ejecutar(
    () =>
      api(
        id ? `/suppliers/${id}` : "/suppliers",
        id ? PUT(datos) : POST(datos),
      ),
    id ? "Proveedor guardado." : "Proveedor registrado.",
  );
}

// ---------- Ventas ----------

export interface DatosPedido {
  customerId: string;
  warehouseId: string;
  discountPct?: number;
  notes: string;
  items: { variantId: string; quantity: number }[];
}

export async function cotizarPedido(datos: DatosPedido) {
  return consultar(() => api<Cotizacion>("/orders/quote", POST(datos)));
}

export async function crearPedido(datos: DatosPedido) {
  const r = await ejecutar(() => api<{ id: string }>("/orders", POST(datos)));
  if (!r.ok) return r;
  redirect(`/ventas/${r.datos.id}?nuevo=1`);
}

export async function despacharPedido(id: string) {
  return ejecutar(
    () => api(`/orders/${id}/dispatch`, POST()),
    "Pedido despachado: las prendas salieron de la bodega.",
  );
}

export async function anularPedido(id: string) {
  return ejecutar(
    () => api(`/orders/${id}/cancel`, POST()),
    "Pedido anulado: las prendas vuelven a estar disponibles.",
  );
}

export interface DatosCliente {
  name: string;
  document: string;
  contact: string;
  phone: string;
  email: string;
  city: string;
  priceListId: string;
  discount: number;
}

export async function guardarCliente(datos: DatosCliente, id?: string) {
  return ejecutar(
    () =>
      api(
        id ? `/customers/${id}` : "/customers",
        id ? PUT(datos) : POST(datos),
      ),
    id ? "Cliente guardado." : "Cliente registrado.",
  );
}

export async function guardarLista(
  datos: { name: string; description: string },
  id?: string,
) {
  return ejecutar(
    () =>
      api(
        id ? `/price-lists/${id}` : "/price-lists",
        id ? PUT(datos) : POST(datos),
      ),
    id
      ? "Lista guardada."
      : "Lista creada. Pon sus precios desde cada referencia.",
  );
}

// ---------- Administración ----------

export async function crearUsuario(datos: {
  name: string;
  email: string;
  roleId: string;
  password: string;
}) {
  return ejecutar(() => api("/admin/users", POST(datos)), "Usuario creado.");
}

export async function guardarUsuario(
  id: string,
  datos: {
    name?: string;
    roleId?: string;
    active?: boolean;
    password?: string;
  },
  mensaje = "Usuario guardado.",
) {
  return ejecutar(() => api(`/admin/users/${id}`, PATCH(datos)), mensaje);
}

export async function guardarRol(
  datos: {
    name: string;
    description: string;
    permissions: Record<Modulo, Nivel>;
  },
  id?: string,
) {
  return ejecutar(
    () =>
      api(
        id ? `/admin/roles/${id}` : "/admin/roles",
        id ? PUT(datos) : POST(datos),
      ),
    id
      ? "Rol guardado. Vale desde la siguiente acción de cada usuario."
      : "Rol creado.",
  );
}

export async function borrarRol(id: string) {
  return ejecutar(
    () => api(`/admin/roles/${id}`, { method: "DELETE" }),
    "Rol borrado.",
  );
}
