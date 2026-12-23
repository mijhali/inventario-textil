"use client";

import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { crearCompra } from "@/app/acciones";
import { avisar } from "@/components/app/avisar";
import { Campo } from "@/components/app/campo";
import { claseSelect } from "@/components/app/filtros";
import { SelectorPrendas } from "@/components/app/selector-prendas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { aCentimos, aSoles, numero, precio } from "@/lib/formato";
import type { Bodega, PrendaBuscada, Proveedor } from "@/lib/tipos";

interface Linea {
  prenda: PrendaBuscada;
  cantidad: string;
  costo: string;
}

export function FormularioCompra({
  bodegas,
  proveedores,
}: {
  bodegas: Bodega[];
  proveedores: Proveedor[];
}) {
  const [proveedor, setProveedor] = useState("");
  const [bodega, setBodega] = useState(bodegas[0]?.id ?? "");
  const [factura, setFactura] = useState("");
  const [notas, setNotas] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [gastos, setGastos] = useState<{ concepto: string; monto: string }[]>([
    { concepto: "Flete", monto: "" },
  ]);
  const [pendiente, iniciar] = useTransition();

  const items = lineas.map((l) => ({
    variantId: l.prenda.id,
    quantity: Number(l.cantidad) || 0,
    unitCost: aCentimos(l.costo) ?? 0,
  }));
  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitCost, 0);
  const gastosValidos = gastos.filter(
    (g) => g.concepto.trim() && aCentimos(g.monto),
  );
  const totalGastos = gastosValidos.reduce(
    (s, g) => s + (aCentimos(g.monto) ?? 0),
    0,
  );
  const unidades = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          avisar(
            await crearCompra({
              supplierId: proveedor,
              warehouseId: bodega,
              invoice: factura.trim(),
              notes: notas.trim(),
              items,
              expenses: gastosValidos.map((g) => ({
                concept: g.concepto.trim(),
                amount: aCentimos(g.monto)!,
              })),
            }),
          );
        });
      }}
    >
      <div className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-3 sm:p-5">
        <Campo id="proveedor" etiqueta="Proveedor">
          <select
            required
            value={proveedor}
            onChange={(e) => setProveedor(e.target.value)}
            className={claseSelect}
          >
            <option value="">Elige…</option>
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Campo>
        <Campo id="bodega" etiqueta="Llega a">
          <select
            value={bodega}
            onChange={(e) => setBodega(e.target.value)}
            className={claseSelect}
          >
            {bodegas.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Campo>
        <Campo id="factura" etiqueta="Factura o guía" opcional>
          <Input
            value={factura}
            onChange={(e) => setFactura(e.target.value)}
            maxLength={40}
            placeholder="F001-000123"
          />
        </Campo>
      </div>

      <div className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="font-semibold">Prendas</h2>
        <SelectorPrendas
          elegidas={lineas.map((l) => l.prenda.id)}
          mostrarDisponible={false}
          onElegir={(p) =>
            setLineas([
              ...lineas,
              {
                prenda: p,
                cantidad: "12",
                costo: p.avgCost ? aSoles(Math.round(p.avgCost)) : "",
              },
            ])
          }
        />
        {lineas.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {lineas.map((l, i) => {
              const cambiar = (k: "cantidad" | "costo", v: string) =>
                setLineas(
                  lineas.map((x, j) => (j === i ? { ...x, [k]: v } : x)),
                );
              return (
                <li
                  key={l.prenda.id}
                  className="flex flex-wrap items-end gap-3 px-3 py-2"
                >
                  <span className="min-w-0 flex-1 basis-48 text-sm">
                    <span className="block truncate font-medium">
                      {l.prenda.product.reference} {l.prenda.product.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {l.prenda.color} · talla {l.prenda.size} · costo prom.
                      actual {precio(l.prenda.avgCost)}
                    </span>
                  </span>
                  <label className="grid gap-1 text-xs text-muted-foreground">
                    Cantidad
                    <Input
                      type="number"
                      min={1}
                      required
                      value={l.cantidad}
                      onChange={(e) => cambiar("cantidad", e.target.value)}
                      className="h-9 w-24 text-right tabular-nums"
                    />
                  </label>
                  <label className="grid gap-1 text-xs text-muted-foreground">
                    Costo unit. S/
                    <Input
                      inputMode="decimal"
                      required
                      value={l.costo}
                      onChange={(e) => cambiar("costo", e.target.value)}
                      className="h-9 w-28 text-right tabular-nums"
                    />
                  </label>
                  <span className="w-28 pb-2 text-right text-sm font-semibold tabular-nums">
                    {precio(
                      (Number(l.cantidad) || 0) * (aCentimos(l.costo) ?? 0),
                    )}
                  </span>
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
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="grid content-start gap-3 rounded-xl border bg-card p-4 sm:p-5">
          <div>
            <h2 className="font-semibold">Gastos adicionales</h2>
            <p className="text-sm text-muted-foreground">
              Flete, estiba, transporte: se reparten entre las prendas según el
              valor de cada línea y entran en su costo.
            </p>
          </div>
          {gastos.map((g, i) => (
            <div key={i} className="flex items-end gap-2">
              <label className="grid flex-1 gap-1 text-xs text-muted-foreground">
                Concepto
                <Input
                  value={g.concepto}
                  onChange={(e) =>
                    setGastos(
                      gastos.map((x, j) =>
                        j === i ? { ...x, concepto: e.target.value } : x,
                      ),
                    )
                  }
                  className="h-9"
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Monto S/
                <Input
                  inputMode="decimal"
                  value={g.monto}
                  onChange={(e) =>
                    setGastos(
                      gastos.map((x, j) =>
                        j === i ? { ...x, monto: e.target.value } : x,
                      ),
                    )
                  }
                  className="h-9 w-28 text-right"
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9"
                aria-label="Quitar gasto"
                onClick={() => setGastos(gastos.filter((_, j) => j !== i))}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 w-fit"
            onClick={() => setGastos([...gastos, { concepto: "", monto: "" }])}
          >
            <Plus aria-hidden="true" /> Gasto
          </Button>
          <Campo id="notas" etiqueta="Notas" opcional>
            <Input
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              maxLength={500}
            />
          </Campo>
        </div>

        <div className="h-fit rounded-xl border bg-card p-4 sm:p-5 lg:sticky lg:top-4">
          <dl className="grid gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Prendas</dt>
              <dd className="tabular-nums">{numero(unidades)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Mercadería</dt>
              <dd className="tabular-nums">{precio(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Gastos</dt>
              <dd className="tabular-nums">{precio(totalGastos)}</dd>
            </div>
            <div className="flex justify-between border-t pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{precio(subtotal + totalGastos)}</dd>
            </div>
            {unidades > 0 && totalGastos > 0 && (
              <p className="text-xs text-muted-foreground">
                Los gastos suman en promedio{" "}
                {precio(Math.round(totalGastos / unidades))} por prenda.
              </p>
            )}
          </dl>
          <Button
            type="submit"
            className="mt-4 w-full"
            disabled={pendiente || lineas.length === 0 || !proveedor}
          >
            {pendiente && (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            )}
            Registrar compra
          </Button>
        </div>
      </div>
    </form>
  );
}
