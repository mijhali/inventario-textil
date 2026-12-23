"use client";

import { LoaderCircle, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buscarPrendas } from "@/app/acciones";
import { Input } from "@/components/ui/input";
import type { PrendaBuscada } from "@/lib/tipos";
import { cn } from "@/lib/utils";

/**
 * Buscador de prendas por referencia, nombre, color, talla o SKU
 * ("jn-501 negro 32"). Muestra lo disponible en la bodega elegida.
 */
export function SelectorPrendas({
  bodega,
  elegidas,
  onElegir,
  mostrarDisponible = true,
}: {
  bodega?: string;
  elegidas: string[];
  onElegir: (p: PrendaBuscada) => void;
  mostrarDisponible?: boolean;
}) {
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState<PrendaBuscada[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ultimo = useRef(0);

  useEffect(() => {
    if (texto.trim().length < 2) return;
    const n = ++ultimo.current;
    const t = setTimeout(async () => {
      setCargando(true);
      const r = await buscarPrendas(texto.trim(), bodega);
      if (n !== ultimo.current) return;
      setCargando(false);
      if (r.ok) {
        setResultados(r.datos);
        setError(null);
      } else setError(r.error);
    }, 250);
    return () => clearTimeout(t);
  }, [texto, bodega]);

  const visibles = texto.trim().length < 2 ? [] : resultados;

  return (
    <div className="grid gap-2">
      <label className="relative block">
        <span className="sr-only">Buscar prendas</span>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Busca: jn-501 negro 32, polo blanco…"
          className="pl-9"
        />
        {cargando && (
          <LoaderCircle
            aria-hidden="true"
            className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
          />
        )}
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {visibles.length > 0 && (
        <ul
          className="max-h-72 divide-y overflow-y-auto rounded-lg border bg-card"
          aria-label="Resultados"
        >
          {visibles.map((p) => {
            const ya = elegidas.includes(p.id);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={ya}
                  onClick={() => onElegir(p)}
                  className={cn(
                    "flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-50",
                    !ya && "cursor-pointer",
                  )}
                >
                  <Plus
                    aria-hidden="true"
                    className="size-4 shrink-0 text-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {p.product.reference} {p.product.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {p.color} · talla {p.size} ·{" "}
                      <span className="font-mono">{p.sku}</span>
                    </span>
                  </span>
                  {mostrarDisponible && (
                    <span className="shrink-0 text-right text-xs tabular-nums">
                      <span
                        className={cn(
                          "block font-semibold",
                          p.available <= 0 && "text-destructive",
                        )}
                      >
                        {p.available} disp.
                      </span>
                      {ya && (
                        <span className="text-muted-foreground">agregada</span>
                      )}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {texto.trim().length >= 2 &&
        !cargando &&
        visibles.length === 0 &&
        !error && (
          <p className="text-sm text-muted-foreground">
            No hay prendas que coincidan.
          </p>
        )}
    </div>
  );
}
