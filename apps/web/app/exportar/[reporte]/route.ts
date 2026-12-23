import { type NextRequest, NextResponse } from "next/server";
import { API_URL } from "@/lib/api";
import { leerToken } from "@/lib/sesion";

const REPORTES = new Set([
  "valorizado",
  "rotacion",
  "rentabilidad",
  "compras",
  "ventas",
]);

/**
 * Descarga el Excel de un reporte. El token vive en una cookie httpOnly, así
 * que el navegador no puede pedirlo directo a la API: esta ruta lo agrega y
 * devuelve el archivo tal cual.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/exportar/[reporte]">,
) {
  const { reporte } = await params;
  if (!REPORTES.has(reporte))
    return NextResponse.json(
      { message: "Ese reporte no existe." },
      { status: 404 },
    );
  const token = await leerToken();
  if (!token) return NextResponse.redirect(new URL("/entrar", request.url));

  const q = new URLSearchParams();
  for (const k of ["desde", "hasta", "bodega", "categoria"]) {
    const v = request.nextUrl.searchParams.get(k);
    if (v) q.set(k, v);
  }
  const respuesta = await fetch(`${API_URL}/reports/${reporte}/excel?${q}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!respuesta.ok) {
    const cuerpo = (await respuesta.json().catch(() => null)) as {
      message?: string;
    } | null;
    return NextResponse.json(
      { message: cuerpo?.message ?? "No se pudo generar el archivo." },
      { status: respuesta.status },
    );
  }
  return new NextResponse(respuesta.body, {
    headers: {
      "Content-Type":
        respuesta.headers.get("Content-Type") ?? "application/octet-stream",
      "Content-Disposition":
        respuesta.headers.get("Content-Disposition") ??
        `attachment; filename="telar-${reporte}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
