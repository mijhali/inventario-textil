import { AlertTriangle, ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { GraficoSemanas } from "@/components/app/grafico-semanas";
import { Cantidad, TipoDeMovimiento } from "@/components/app/insignias";
import {
  Caja,
  Cifra,
  Encabezado,
  Pagina,
  Vacio,
} from "@/components/app/pagina";
import { Button } from "@/components/ui/button";
import {
  fechaHora,
  numero,
  plural,
  porcentaje,
  precioCorto,
} from "@/lib/formato";
import { api, puede, usuarioActual } from "@/lib/sesion";
import type { Inicio } from "@/lib/tipos";

export const metadata = { title: "Inicio" };

export default async function PaginaInicio() {
  const [usuario, d] = await Promise.all([
    usuarioActual(),
    api<Inicio>("/dashboard"),
  ]);
  const nombre = usuario.name.split(" ")[0];
  const mes = new Intl.DateTimeFormat("es-PE", {
    month: "long",
    timeZone: "UTC",
  })
    .format(new Date(`${d.today}T12:00:00Z`))
    .toLowerCase();
  const totalSemanas = d.salesWeeks.reduce((s, w) => s + w.total, 0);

  return (
    <Pagina ancha>
      <Encabezado
        titulo={`Hola, ${nombre}`}
        descripcion={`Así va la distribuidora hoy. Entraste como ${usuario.role.name}.`}
      >
        {puede(usuario, "SALES", "EDIT") && (
          <Button asChild>
            <Link href="/ventas/nuevo">
              <Plus aria-hidden="true" /> Nuevo pedido
            </Link>
          </Button>
        )}
        {puede(usuario, "INVENTORY", "EDIT") && (
          <Button asChild variant="outline">
            <Link href="/inventario/nuevo">Registrar movimiento</Link>
          </Button>
        )}
      </Encabezado>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Cifra
          titulo={
            d.stock.value === null
              ? "Prendas en bodega"
              : "Inventario valorizado"
          }
          valor={
            d.stock.value === null
              ? numero(d.stock.units)
              : precioCorto(d.stock.value)
          }
          detalle={
            d.stock.value === null
              ? "prendas en las dos bodegas"
              : `${plural(d.stock.units, "prenda", "prendas")} al costo promedio`
          }
        />
        <Cifra
          titulo="Comprometidas en pedidos"
          valor={numero(d.stock.reserved)}
          detalle={`${numero(d.stock.units - d.stock.reserved)} disponibles para vender`}
        />
        <Cifra
          titulo="Pedidos pendientes"
          valor={numero(d.pending.count)}
          detalle={`${precioCorto(d.pending.total)} por despachar`}
          tono={d.pending.count ? "aviso" : undefined}
        />
        <Cifra
          titulo={`Ventas de ${mes}`}
          valor={precioCorto(d.month.total)}
          detalle={
            d.month.marginPct === null
              ? plural(
                  d.month.orders,
                  "pedido despachado",
                  "pedidos despachados",
                )
              : `Margen ${precioCorto(d.month.margin ?? 0)} (${porcentaje(d.month.marginPct)})`
          }
          tono={d.month.marginPct !== null ? "exito" : undefined}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Caja
          titulo="Ventas despachadas, últimas 8 semanas"
          accion={
            <span className="text-sm text-muted-foreground tabular-nums">
              {precioCorto(totalSemanas)}
            </span>
          }
        >
          <GraficoSemanas semanas={d.salesWeeks} />
        </Caja>

        <Caja
          titulo={
            <span className="flex items-center gap-2">
              <AlertTriangle aria-hidden="true" className="size-4 text-aviso" />
              Bajo el mínimo
              <span className="rounded-full bg-aviso/15 px-2 text-xs font-semibold text-[oklch(0.45_0.12_60)]">
                {d.alerts.count}
              </span>
            </span>
          }
          accion={
            d.alerts.count > 0 && (
              <Link
                href="/inventario?alerta=1"
                className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                Ver todas <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            )
          }
        >
          {d.alerts.items.length === 0 ? (
            <Vacio titulo="Todo en orden">
              Ninguna variante está por debajo de su mínimo.
            </Vacio>
          ) : (
            <ul className="divide-y">
              {d.alerts.items.map((a) => (
                <li
                  key={a.variantId}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{a.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {a.color} · talla {a.size} · {a.sku}
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block font-semibold text-aviso">
                      {a.available} disp.
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      mínimo {a.minStock}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Caja>
      </div>

      <Caja
        className="mt-4"
        titulo="Últimos movimientos de bodega"
        accion={
          puede(usuario, "INVENTORY") && (
            <Link
              href="/inventario/movimientos"
              className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              Historial <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          )
        }
      >
        <ul className="divide-y">
          {d.recentMovements.map((m) => (
            <li
              key={m.id}
              className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-2.5 text-sm"
            >
              <TipoDeMovimiento tipo={m.type} />
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {m.variant.product.name} · {m.variant.sku}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {m.warehouse.code} · {fechaHora(m.createdAt)} ·{" "}
                  {m.user?.name ?? "Sistema"}
                </span>
              </span>
              <Cantidad n={m.quantity} />
            </li>
          ))}
        </ul>
      </Caja>
    </Pagina>
  );
}
