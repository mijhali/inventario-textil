// Cliente de la API de Telar Índigo. Lo usan el servidor y el navegador.
export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4200"
).replace(/\/$/, "");

/** Error con el mensaje de la API, listo para mostrar. */
export class ErrorApi extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly cuerpo?: unknown,
  ) {
    super(message);
  }
}

export async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`${API_URL}${ruta}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ErrorApi(
      0,
      "No pudimos conectarnos con el servidor. Inténtalo de nuevo en un momento.",
    );
  }
  if (respuesta.status === 204) return null as T;
  const cuerpo = (await respuesta.json().catch(() => null)) as
    (T & { message?: string | string[] }) | null;
  if (!respuesta.ok) {
    const mensaje = cuerpo?.message;
    throw new ErrorApi(
      respuesta.status,
      Array.isArray(mensaje)
        ? mensaje.map((m) => m.replace(/^[\w.]+: /, "")).join(" ")
        : (mensaje ?? "Algo salió mal. Inténtalo de nuevo en un momento."),
      cuerpo,
    );
  }
  return cuerpo as T;
}
