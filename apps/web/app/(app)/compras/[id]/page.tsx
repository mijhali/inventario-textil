import { PackageCheck, XCircle } from "lucide-react";
import Link from "next/link";
import { anularCompra, recibirCompra } from "@/app/acciones";
import { AvisoUrl } from "@/components/app/aviso-url";
import { BotonAccion } from "@/components/app/boton-accion";
import { EstadoDeCompra } from "@/components/app/insignias";
import { Caja, Dato, Encabezado, Pagina } from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { codigoCompra, fechaHora, numero, plural, precio } from "@/lib/formato";
import { api, exigir, puede } from "@/lib/sesion";
import type { Compra } from "@/lib/tipos";

type Item = Compra["items"][number];

export async function generateMetadata({ params }: PageProps<"/compras/[id]">) {
  const c = await api<Compra>(`/purchases/${(await params).id}`);
  return { title: `Compra ${codigoCompra(c.number)}` };
}

export default async function DetalleCompra({
  params,
}: PageProps<"/compras/[id]">) {
  const usuario = await exigir(["PURCHASES", "VIEW"], ["INVENTORY", "EDIT"]);
  const c = await api<Compra>(`/purchases/${(await params).id}`);
  const unidades = c.items.reduce((s, i) => s + i.quantity, 0);
  const recibir =
    c.status === "ORDERED" &&
    (puede(usuario, "PURCHASES", "EDIT") ||
      puede(usuario, "INVENTORY", "EDIT"));
  const anular = c.status === "ORDERED" && puede(usuario, "PURCHASES", "EDIT");

  const columnas: Columna<Item>[] = [
    {
      titulo: "Prenda",
      movil: "titulo",
      celda: (i) => (
        <span>
          <Link
            href={`/productos/${i.variant.product.id}`}
            className="hover:underline"
          >
            {i.variant.product.reference} {i.variant.product.name}
          </Link>
          <span className="block text-xs font-normal text-muted-foreground">
            {i.variant.color} · talla {i.variant.size} ·{" "}
            <span className="font-mono">{i.variant.sku}</span>
          </span>
        </span>
      ),
    },
    { titulo: "Cantidad", numero: true, celda: (i) => numero(i.quantity) },
    { titulo: "Costo unit.", numero: true, celda: (i) => precio(i.unitCost) },
    {
      titulo: "Puesto en bodega",
      numero: true,
      celda: (i) =>
        i.landedCost === null ? "Al recibir" : precio(Math.round(i.landedCost)),
    },
    {
      titulo: "Subtotal",
      numero: true,
      celda: (i) => precio(i.quantity * i.unitCost),
    },
  ];

  return (
    <Pagina>
      <AvisoUrl
        parametro="nueva"
        mensaje="Compra registrada. Queda por recibir."
      />
      <Encabezado
        volver={{ href: "/compras", texto: "Compras" }}
        titulo={
          <span className="flex flex-wrap items-center gap-3">
            Compra {codigoCompra(c.number)} <EstadoDeCompra estado={c.status} />
          </span>
        }
        descripcion={c.supplier.name}
      >
        {recibir && (
          <BotonAccion
            accion={recibirCompra.bind(null, c.id)}
            texto="Recibir en bodega"
            icono={<PackageCheck aria-hidden="true" />}
            confirmar={`¿Recibir ${numero(unidades)} prendas en ${c.warehouse.name}?`}
            detalle="Se suma el stock, se reparten los gastos y se recalcula el costo promedio de cada variante. No se puede deshacer."
          />
        )}
        {anular && (
          <BotonAccion
            accion={anularCompra.bind(null, c.id)}
            texto="Anular"
            variante="destructive"
            icono={<XCircle aria-hidden="true" />}
            confirmar="¿Anular esta compra?"
            detalle="Queda en el historial como anulada y ya no se podrá recibir."
          />
        )}
      </Encabezado>

      <dl className="mb-4 grid grid-cols-2 gap-4 rounded-xl border bg-card p-4 sm:grid-cols-4">
        <Dato etiqueta="RUC">{c.supplier.ruc}</Dato>
        <Dato etiqueta="Llega a">{c.warehouse.name}</Dato>
        <Dato etiqueta="Factura o guía">{c.invoice || "—"}</Dato>
        <Dato etiqueta="Registró">{c.createdBy?.name ?? "—"}</Dato>
        <Dato etiqueta="Registrada">{fechaHora(c.createdAt)}</Dato>
        <Dato etiqueta="Recibida">
          {c.receivedAt ? fechaHora(c.receivedAt) : "Todavía no"}
        </Dato>
        {c.notes && <Dato etiqueta="Notas">{c.notes}</Dato>}
      </dl>

      <Caja
        titulo={`${plural(c.items.length, "línea", "líneas")} · ${plural(unidades, "prenda", "prendas")}`}
      >
        <Tabla
          etiqueta="Líneas de la compra"
          columnas={columnas}
          filas={c.items}
          clave={(i) => i.id}
          pie={["Mercadería", numero(unidades), null, null, precio(c.subtotal)]}
        />
      </Caja>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Caja titulo="Gastos adicionales">
          {c.expenses.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted-foreground">
              Sin gastos adicionales.
            </p>
          ) : (
            <ul className="divide-y text-sm">
              {c.expenses.map((g) => (
                <li key={g.id} className="flex justify-between px-4 py-2">
                  <span>{g.concept}</span>
                  <span className="tabular-nums">{precio(g.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Caja>
        <Caja titulo="Total">
          <dl className="grid gap-2 p-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Mercadería</dt>
              <dd className="tabular-nums">{precio(c.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Gastos</dt>
              <dd className="tabular-nums">{precio(c.expensesTotal)}</dd>
            </div>
            <div className="flex justify-between border-t pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">
                {precio(c.subtotal + c.expensesTotal)}
              </dd>
            </div>
          </dl>
        </Caja>
      </div>
    </Pagina>
  );
}
