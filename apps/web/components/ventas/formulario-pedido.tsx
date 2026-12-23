"use client";

import { LoaderCircle, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { cotizarPedido, crearPedido } from "@/app/acciones";
import { avisar } from "@/components/app/avisar";
import { Campo } from "@/components/app/campo";
import { claseSelect } from "@/components/app/filtros";
import { SelectorPrendas } from "@/components/app/selector-prendas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { numero, precio } from "@/lib/formato";
import type { Bodega, Cliente, Cotizacion, PrendaBuscada } from "@/lib/tipos";
import { cn } from "@/lib/utils";

interface Linea {
  prenda: PrendaBuscada;
  cantidad: string;
}

export function FormularioPedido({
  bodegas,
  clientes,
}: {
  bodegas: Bodega[];
  clientes: Cliente[];
}) {
  const [cliente, setCliente] = useState("");
  const [bodega, setBodega] = useState(bodegas[0]?.id ?? "");
  const [descuento, setDescuento] = useState<string>("");
  const [notas, setNotas] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [errorCotizacion, setErrorCotizacion] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const ultimo = useRef(0);
  const elegido = clientes.find((c) => c.id === cliente);

  const items = lineas
    .map((l) => ({ variantId: l.prenda.id, quantity: Number(l.cantidad) }))
    .filter((i) => Number.isInteger(i.quantity) && i.quantity > 0);
  const datos = {
    customerId: cliente,
    warehouseId: bodega,
    discountPct: descuento === "" ? undefined : Number(descuento),
    notes: notas.trim(),
    items,
  };
  const clave = JSON.stringify([cliente, bodega, descuento, items]);

  // Vista previa de precios: se recalcula al cambiar cliente, cantidades o descuento.
  useEffect(() => {
    if (!cliente || items.length === 0) return;
    const n = ++ultimo.current;
    const t = setTimeout(async () => {
      const r = await cotizarPedido(datos);
      if (n !== ultimo.current) return;
      if (r.ok) {
        setCotizacion(r.datos);
        setErrorCotizacion(null);
      } else {
        setCotizacion(null);
        setErrorCotizacion(r.error);
      }
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `clave` resume los datos
  }, [clave]);

  const vista = cliente && items.length ? cotizacion : null;
  const precioDe = (id: string) => vista?.lines.find((l) => l.variantId === id);
  const faltan = lineas.filter((l) => Number(l.cantidad) > l.prenda.available);

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          avisar(await crearPedido(datos));
        });
      }}
    >
      <div className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_14rem_8rem] sm:p-5">
        <Campo
          id="cliente"
          etiqueta="Cliente"
          ayuda={
            elegido
              ? `Lista ${elegido.priceList.name}${elegido.discount ? ` · descuento habitual ${elegido.discount} %` : ""} · ${elegido.city}`
              : undefined
          }
        >
          <select
            required
            value={cliente}
            onChange={(e) => {
              setCliente(e.target.value);
              setDescuento("");
            }}
            className={claseSelect}
          >
            <option value="">Elige…</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.city}
              </option>
            ))}
          </select>
        </Campo>
        <Campo id="bodega" etiqueta="Despacha">
          <select
            value={bodega}
            onChange={(e) => {
              setBodega(e.target.value);
              setLineas([]);
            }}
            className={claseSelect}
          >
            {bodegas.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Campo>
        <Campo id="descuento" etiqueta="Descuento %">
          <Input
            type="number"
            min={0}
            max={30}
            value={descuento}
            placeholder={elegido ? String(elegido.discount) : "0"}
            onChange={(e) => setDescuento(e.target.value)}
          />
        </Campo>
      </div>

      <div className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5">
        <div>
          <h2 className="font-semibold">Prendas</h2>
          <p className="text-sm text-muted-foreground">
            El disponible es el de la bodega que despacha. Una docena surtida de
            la misma referencia ya paga precio de docena.
          </p>
        </div>
        <SelectorPrendas
          bodega={bodega}
          elegidas={lineas.map((l) => l.prenda.id)}
          onElegir={(p) =>
            setLineas([
              ...lineas,
              {
                prenda: p,
                cantidad: String(Math.min(6, Math.max(1, p.available))),
              },
            ])
          }
        />
        {lineas.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {lineas.map((l, i) => {
              const p = precioDe(l.prenda.id);
              const excede = Number(l.cantidad) > l.prenda.available;
              return (
                <li
                  key={l.prenda.id}
                  className="flex flex-wrap items-center gap-3 px-3 py-2"
                >
                  <span className="min-w-0 flex-1 basis-48 text-sm">
                    <span className="block truncate font-medium">
                      {l.prenda.product.reference} {l.prenda.product.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {l.prenda.color} · talla {l.prenda.size} ·{" "}
                      {l.prenda.available} disponibles
                    </span>
                  </span>
                  <Input
                    type="number"
                    min={1}
                    required
                    aria-label="Cantidad"
                    value={l.cantidad}
                    onChange={(e) =>
                      setLineas(
                        lineas.map((x, j) =>
                          j === i ? { ...x, cantidad: e.target.value } : x,
                        ),
                      )
                    }
                    className={cn(
                      "h-9 w-20 text-right tabular-nums",
                      excede && "border-destructive",
                    )}
                  />
                  <span className="w-36 text-right text-sm tabular-nums">
                    {p ? (
                      <>
                        <span className="block font-semibold">
                          {precio(p.lineTotal)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {precio(p.unitPrice)} c/u
                        </span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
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
                  {excede && (
                    <p className="basis-full text-xs text-destructive">
                      Solo hay {l.prenda.available} disponibles: el pedido no se
                      podrá crear así.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="rounded-xl border bg-card p-4 sm:p-5">
          <Campo
            id="notas"
            etiqueta="Notas"
            opcional
            ayuda="Por ejemplo, la agencia de transporte o la fecha de entrega."
          >
            <Input
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              maxLength={500}
            />
          </Campo>
        </div>
        <div className="h-fit rounded-xl border bg-card p-4 sm:p-5">
          {errorCotizacion && (
            <p className="mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errorCotizacion}
            </p>
          )}
          <dl className="grid gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Prendas</dt>
              <dd className="tabular-nums">
                {numero(items.reduce((s, i) => s + i.quantity, 0))}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="tabular-nums">
                {vista ? precio(vista.subtotal) : "—"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">
                Descuento {vista ? `${vista.discountPct} %` : ""}
              </dt>
              <dd className="tabular-nums">
                {vista ? `−${precio(vista.discount)}` : "—"}
              </dd>
            </div>
            <div className="flex justify-between border-t pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">
                {vista ? precio(vista.total) : "—"}
              </dd>
            </div>
          </dl>
          <Button
            type="submit"
            className="mt-4 w-full"
            disabled={
              pendiente || !cliente || items.length === 0 || faltan.length > 0
            }
          >
            {pendiente && (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            )}
            Crear pedido y comprometer stock
          </Button>
        </div>
      </div>
    </form>
  );
}
