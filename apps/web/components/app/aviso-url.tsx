"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/** Muestra un aviso si la dirección trae ?<parametro> y lo quita de la barra. */
export function AvisoUrl({
  parametro,
  mensaje,
}: {
  parametro: string;
  mensaje: string;
}) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has(parametro)) {
      toast.success(mensaje);
      url.searchParams.delete(parametro);
      window.history.replaceState(null, "", url);
    }
  }, [parametro, mensaje]);
  return null;
}
