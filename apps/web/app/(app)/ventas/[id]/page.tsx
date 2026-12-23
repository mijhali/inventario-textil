import { Truck, XCircle } from "lucide-react";
import Link from "next/link";
import { anularPedido, despacharPedido } from "@/app/acciones";
import { AvisoUrl } from "@/components/app/aviso-url";
import { BotonAccion } from "@/components/app/boton-accion";
import { EstadoDePedido } from "@/components/app/insignias";
import { Caja, Dato, Encabezado, Pagina } from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import {
  codigoPedido,
  fechaHora,
  numero,
  plural,
  porcentaje,
  precio,
} from "@/lib/formato";
import { api, exigir, puede } from "@/lib/sesion";
import type { Pedido } from "@/lib/tipos";

type Item = Pedido["items"][number];

export async function generateMetadata({ params }: PageProps<"/ventas/[id]">) {
  const o = await api<Pedido>(`/orders/${(await params).id}`);
  return { title: `Pedido ${codigoPedido(o.number)}` };
}

export default async function DetallePedido({
  params,
}: PageProps<"/ventas/[id]">) {
  const usuario = await exigir(["SALES", "VIEW"], ["INVENTORY", "VIEW"]);
  const o = await api<Pedido>(`/orders/${(await params).id}`);
  const unidades = o.items.reduce((s, i) => s + i.quantity, 0);
  const despachar =
    o.status === "PENDING" &&
    (puede(usuario, "SALES", "EDIT") || puede(usuario, "INVENTORY", "EDIT"));
  const anular = o.status === "PENDING" && puede(usuario, "SALES", "EDIT");
  const verMargen = puede(usuario, "REPORTS") && o.costTotal !== null;
  const margen = verMargen ? o.total - o.costTotal! : 0;

  const columnas: Columna<Item>[] = [
    {
      titulo: "Prenda",
      movil: "titulo",
      celda: (i) => (
        <span>
          {puede(usuario, "PRODUCTS") ? (
            <Link
              href={`/productos/${i.variant.product.id}`}
              className="hover:underline"
            >
              {i.variant.product.reference} {i.variant.product.name}
            </Link>
          ) : (
            `${i.variant.product.reference} ${i.variant.product.name}`
          )}
          <span className="block text-xs font-normal text-muted-foreground">
            {i.variant.color} · talla {i.variant.size} ·{" "}
            <span className="font-mono">{i.variant.sku}</span>
          </span>
        </span>
      ),
    },
    { titulo: "Cantidad", numero: true, celda: (i) => numero(i.quantity) },
    { titulo: "Precio", numero: true, celda: (i) => precio(i.unitPrice) },
    ...(verMargen
      ? [
          {
            titulo: "Costo",
            numero: true,
            celda: (i: Item) => precio(Math.round(i.unitCost ?? 0)),
          },
        ]
      : []),
    { titulo: "Importe", numero: true, celda: (i) => precio(i.lineTotal) },
  ];

  return (
    <Pagina>
      <AvisoUrl
        parametro="nuevo"
        mensaje="Pedido creado: las prendas quedaron comprometidas."
      />
      <Encabezado
        volver={{ href: "/ventas", texto: "Pedidos" }}
        titulo={
          <span className="flex flex-wrap items-center gap-3">
            Pedido {codigoPedido(o.number)} <EstadoDePedido estado={o.status} />
          </span>
        }
        descripcion={`${o.customer.name} · ${o.customer.city}`}
      >
        {despachar && (
          <BotonAccion
            accion={despacharPedido.bind(null, o.id)}
            texto="Despachar"
            icono={<Truck aria-hidden="true" />}
            confirmar={`¿Despachar ${numero(unidades)} prendas desde ${o.warehouse.name}?`}
            detalle="Las prendas salen de la bodega y se fija su costo para el margen. No se puede deshacer."
          />
        )}
        {anular && (
          <BotonAccion
            accion={anularPedido.bind(null, o.id)}
            texto="Anular"
            variante="destructive"
            icono={<XCircle aria-hidden="true" />}
            confirmar="¿Anular este pedido?"
            detalle="Las prendas comprometidas vuelven a estar disponibles."
          />
        )}
      </Encabezado>

      <dl className="mb-4 grid grid-cols-2 gap-4 rounded-xl border bg-card p-4 sm:grid-cols-4">
        <Dato etiqueta="Documento">{o.customer.document}</Dato>
        <Dato etiqueta="Lista de precios">{o.priceList.name}</Dato>
        <Dato etiqueta="Despacha">{o.warehouse.name}</Dato>
        <Dato etiqueta="Vendedor">{o.createdBy?.name ?? "—"}</Dato>
        <Dato etiqueta="Creado">{fechaHora(o.createdAt)}</Dato>
        <Dato etiqueta={o.status === "CANCELLED" ? "Anulado" : "Despachado"}>
          {o.dispatchedAt
            ? fechaHora(o.dispatchedAt)
            : o.cancelledAt
              ? fechaHora(o.cancelledAt)
              : "Pendiente"}
        </Dato>
        {o.customer.phone && (
          <Dato etiqueta="Teléfono">{o.customer.phone}</Dato>
        )}
        {o.notes && <Dato etiqueta="Notas">{o.notes}</Dato>}
      </dl>

      <Caja
        titulo={`${plural(o.items.length, "línea", "líneas")} · ${plural(unidades, "prenda", "prendas")}`}
      >
        <Tabla
          etiqueta="Líneas del pedido"
          columnas={columnas}
          filas={o.items}
          clave={(i) => i.id}
        />
        <dl className="ml-auto grid max-w-sm gap-2 border-t p-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Subtotal</dt>
            <dd className="tabular-nums">{precio(o.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">
              Descuento {o.discountPct} %
            </dt>
            <dd className="tabular-nums">−{precio(o.discount)}</dd>
          </div>
          <div className="flex justify-between border-t pt-2 text-base font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{precio(o.total)}</dd>
          </div>
          {verMargen && (
            <>
              <div className="flex justify-between text-muted-foreground">
                <dt>Costo de lo vendido</dt>
                <dd className="tabular-nums">{precio(o.costTotal!)}</dd>
              </div>
              <div className="flex justify-between font-semibold text-exito">
                <dt>Margen</dt>
                <dd className="tabular-nums">
                  {precio(margen)} ({porcentaje((margen / o.total) * 100)})
                </dd>
              </div>
            </>
          )}
        </dl>
      </Caja>
    </Pagina>
  );
}
