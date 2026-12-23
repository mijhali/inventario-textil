import { type NextRequest, NextResponse } from "next/server";

// Revisión rápida antes de mostrar el sistema: sin cookie de sesión, a entrar.
// La validez del token la comprueba la API en cada pedido.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("telar_sesion")) {
    const entrar = new URL("/entrar", request.url);
    if (request.nextUrl.pathname !== "/")
      entrar.searchParams.set("volver", request.nextUrl.pathname);
    return NextResponse.redirect(entrar);
  }
}

export const config = {
  matcher: ["/((?!entrar|_next|icon.svg|favicon.ico).*)"],
};
