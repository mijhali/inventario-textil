"use client";

import {
  ArrowDownToLine,
  ArrowRightLeft,
  ArrowUpFromLine,
  ClipboardCheck,
  LoaderCircle,
  Trash2,
} from "lucide-react";
import { useState, useTransition } from "react";
import { type DatosOperacion, registrarOperacion } from "@/app/acciones";
import { avisar } from "@/components/app/avisar";
import { Campo } from "@/components/app/campo";
import { claseSelect } from "@/components/app/filtros";
import { SelectorPrendas } from "@/components/app/selector-prendas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Bodega, PrendaBuscada } from "@/lib/tipos";
import { cn } from "@/lib/utils";

type Tipo = DatosOperacion["type"];

const TIPOS: {
  valor: Tipo;
  texto: string;
  ayuda: string;
  Icono: typeof ArrowDownToLine;
  motivo: string;
}[] = [
  {
    valor: "ENTRY",
    texto: "Entrada",
    ayuda: "Suma prendas: devolución de cliente, muestra que vuelve…",
    Icono: ArrowDownToLine,
    motivo: "Devolución de cliente",
  },
  {
    valor: "EXIT",
    texto: "Salida",
    ayuda: "Resta prendas disponibles: merma, falla, muestra…",
    Icono: ArrowUpFromLine,
    motivo: "Prendas con falla",
  },
  {
    valor: "ADJUSTMENT",
    texto: "Ajuste por conteo",
    ayuda: "Escribe lo que contaste; el sistema registra la diferencia.",
    Icono: ClipboardCheck,
    motivo: "Conteo físico",
  },
  {
    valor: "TRANSFER",
    texto: "Traslado",
    ayuda: "Mueve prendas disponibles de una bodega a la otra.",
    Icono: ArrowRightLeft,
    motivo: "Reposición de tienda",
  },
];

interface Linea {
  prenda: PrendaBuscada;
  cantidad: string;
}

export function FormularioOperacion({
  bodegas,
  tipoInicial,
}: {
  bodegas: Bodega[];
  tipoInicial?: string;
}) {
  const [tipo, setTipo] = useState<Tipo>(
    TIPOS.some((t) => t.valor === tipoInicial)
      ? (tipoInicial as Tipo)
      : "ENTRY",
  );
  const [bodega, setBodega] = useState(bodegas[0]?.id ?? "");
  const [destino, setDestino] = useState(bodegas[1]?.id ?? "");
  const [nota, setNota] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [pendiente, iniciar] = useTransition();
  const actual = TIPOS.find((t) => t.valor === tipo)!;

  const cambiarBodega = (id: string) => {
    setBodega(id);
    // Lo disponible cambia con la bodega: se vuelve a elegir.
    setLineas([]);
    if (id === destino) setDestino(bodegas.find((b) => b.id !== id)?.id ?? "");
  };

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          avisar(
            await registrarOperacion({
              type: tipo,
              warehouseId: bodega,
              toWarehouseId: tipo === "TRANSFER" ? destino : undefined,
              note: nota.trim(),
              items: lineas.map((l) => ({
                variantId: l.prenda.id,
                quantity: Number(l.cantidad),
              })),
            }),
          );
        });
      }}
    >
      <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="mb-2 text-sm font-medium">Tipo de movimiento</legend>
        {TIPOS.map((t) => (
          <label
            key={t.valor}
            className={cn(
              "flex cursor-pointer gap-3 rounded-xl border bg-card p-3 text-sm has-[:checked]:border-primary has-[:checked]:ring-2 has-[:checked]:ring-primary/20 has-[:focus-visible]:ring-2",
            )}
          >
            <input
              type="radio"
              name="tipo"
              value={t.valor}
              checked={tipo === t.valor}
              onChange={() => setTipo(t.valor)}
              className="sr-only"
            />
            <t.Icono
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-primary"
            />
            <span>
              <span className="block font-semibold">{t.texto}</span>
              <span className="text-muted-foreground">{t.ayuda}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 sm:p-5">
        <Campo
          id="bodega"
          etiqueta={tipo === "TRANSFER" ? "Sale de" : "Bodega"}
        >
          <select
            value={bodega}
            onChange={(e) => cambiarBodega(e.target.value)}
            className={claseSelect}
          >
            {bodegas.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Campo>
        {tipo === "TRANSFER" ? (
          <Campo id="destino" etiqueta="Llega a">
            <select
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
              className={claseSelect}
            >
              {bodegas
                .filter((b) => b.id !== bodega)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
          </Campo>
        ) : (
          <div className="hidden sm:block" />
        )}
        <div className="sm:col-span-2">
          <Campo
            id="nota"
            etiqueta="Motivo"
            ayuda="Queda en el historial y en el registro de actividad."
          >
            <Input
              required
              minLength={3}
              maxLength={300}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder={actual.motivo}
            />
          </Campo>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="font-semibold">Prendas</h2>
        <SelectorPrendas
          bodega={bodega}
          elegidas={lineas.map((l) => l.prenda.id)}
          onElegir={(p) =>
            setLineas([
              ...lineas,
              {
                prenda: p,
                cantidad: tipo === "ADJUSTMENT" ? String(p.onHand) : "1",
              },
            ])
          }
        />
        {lineas.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {lineas.map((l, i) => {
              const n = Number(l.cantidad);
              const diferencia =
                tipo === "ADJUSTMENT" && l.cantidad !== ""
                  ? n - l.prenda.onHand
                  : null;
              const excede =
                (tipo === "EXIT" || tipo === "TRANSFER") &&
                n > l.prenda.available;
              return (
                <li
                  key={l.prenda.id}
                  className="flex flex-wrap items-center gap-3 px-3 py-2"
                >
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-medium">
                      {l.prenda.product.reference} {l.prenda.product.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {l.prenda.color} · talla {l.prenda.size} · hay{" "}
                      {l.prenda.onHand}, {l.prenda.available} disponibles
                    </span>
                  </span>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    {tipo === "ADJUSTMENT" ? "Contadas" : "Cantidad"}
                    <Input
                      type="number"
                      min={tipo === "ADJUSTMENT" ? 0 : 1}
                      required
                      value={l.cantidad}
                      onChange={(e) =>
                        setLineas(
                          lineas.map((x, j) =>
                            j === i ? { ...x, cantidad: e.target.value } : x,
                          ),
                        )
                      }
                      className={cn(
                        "h-9 w-24 text-right tabular-nums",
                        excede && "border-destructive",
                      )}
                    />
                  </label>
                  {diferencia !== null && (
                    <span
                      className={cn(
                        "w-12 text-right text-sm font-semibold tabular-nums",
                        diferencia > 0
                          ? "text-exito"
                          : diferencia < 0
                            ? "text-destructive"
                            : "text-muted-foreground",
                      )}
                    >
                      {diferencia > 0 ? `+${diferencia}` : diferencia}
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9"
                    aria-label="Quitar"
                    onClick={() => setLineas(lineas.filter((_, j) => j !== i))}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                  {excede && (
                    <p className="basis-full text-xs text-destructive">
                      Solo hay {l.prenda.available} disponibles en esta bodega.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex justify-end">
        <Button
          type="submit"
          size="lg"
          disabled={pendiente || lineas.length === 0}
        >
          {pendiente && (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          )}
          Registrar {actual.texto.toLowerCase()}
        </Button>
      </div>
    </form>
  );
}
