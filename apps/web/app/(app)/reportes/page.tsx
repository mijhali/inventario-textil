import { Download } from "lucide-react";
import Link from "next/link";
import { Fecha, Filtros, Seleccion } from "@/components/app/filtros";
import { Insignia } from "@/components/app/insignias";
import {
  Caja,
  Cifra,
  Encabezado,
  Pagina,
  Vacio,
} from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { Button } from "@/components/ui/button";
import {
  fecha,
  fechaHora,
  numero,
  porcentaje,
  precio,
  precioCorto,
} from "@/lib/formato";
import { api, consulta, exigir } from "@/lib/sesion";
import type {
  Bodega,
  Categoria,
  HistorialCompras,
  HistorialVentas,
  Rentabilidad,
  Rotacion,
  Valorizado,
} from "@/lib/tipos";
import { cn } from "@/lib/utils";

export const metadata = { title: "Reportes" };

const REPORTES = [
  {
    id: "valorizado",
    texto: "Inventario valorizado",
    ayuda: "Existencia de hoy por referencia, al costo promedio ponderado.",
  },
  {
    id: "rotacion",
    texto: "Rotación",
    ayuda:
      "Prendas vendidas ÷ existencia promedio del periodo, y cuántos días dura el stock al ritmo de venta.",
  },
  {
    id: "rentabilidad",
    texto: "Rentabilidad",
    ayuda:
      "Venta neta (con descuentos), costo y margen por referencia de los pedidos despachados.",
  },
  {
    id: "compras",
    texto: "Historial de compras",
    ayuda: "Compras recibidas en el periodo, con sus gastos adicionales.",
  },
  {
    id: "ventas",
    texto: "Historial de ventas",
    ayuda:
      "Pedidos creados en el periodo, con su costo y margen cuando ya salieron.",
  },
] as const;
type Id = (typeof REPORTES)[number]["id"];

export default async function PaginaReportes({
  searchParams,
}: PageProps<"/reportes">) {
  await exigir(["REPORTS", "VIEW"]);
  const sp = (await searchParams) as Record<string, string | undefined>;
  const id: Id = REPORTES.some((r) => r.id === sp.r)
    ? (sp.r as Id)
    : "valorizado";
  const actual = REPORTES.find((r) => r.id === id)!;
  const filtros = {
    desde: sp.desde,
    hasta: sp.hasta,
    bodega: sp.bodega,
    categoria: sp.categoria,
  };
  const conPeriodo = id !== "valorizado";
  const [bodegas, categorias, datos] = await Promise.all([
    api<Bodega[]>("/warehouses"),
    api<Categoria[]>("/categories"),
    api<unknown>(`/reports/${id}${consulta(filtros)}`),
  ]);

  return (
    <Pagina ancha>
      <Encabezado titulo="Reportes" descripcion={actual.ayuda}>
        <Button asChild variant="outline">
          <a href={`/exportar/${id}${consulta(filtros)}`} download>
            <Download aria-hidden="true" /> Exportar a Excel
          </a>
        </Button>
      </Encabezado>

      <nav
        aria-label="Reportes"
        className="mb-4 flex gap-1 overflow-x-auto rounded-xl border bg-card p-1"
      >
        {REPORTES.map((r) => (
          <Link
            key={r.id}
            href={`/reportes${consulta({ r: r.id, desde: sp.desde, hasta: sp.hasta })}`}
            aria-current={r.id === id ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground",
              r.id === id &&
                "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
            )}
          >
            {r.texto}
          </Link>
        ))}
      </nav>

      <Caja>
        <Filtros limpiar={`/reportes?r=${id}`}>
          <input type="hidden" name="r" value={id} />
          {conPeriodo && (
            <Fecha
              nombre="desde"
              etiqueta="Desde"
              valor={sp.desde ?? (datos as Rotacion).period?.desde}
            />
          )}
          {conPeriodo && (
            <Fecha
              nombre="hasta"
              etiqueta="Hasta"
              valor={sp.hasta ?? (datos as Rotacion).period?.hasta}
            />
          )}
          {id !== "compras" && id !== "rotacion" && (
            <Seleccion
              nombre="bodega"
              etiqueta="Bodega"
              valor={sp.bodega}
              todos="Las dos"
              opciones={bodegas.map((b) => ({ valor: b.id, texto: b.name }))}
            />
          )}
          {(id === "valorizado" ||
            id === "rotacion" ||
            id === "rentabilidad") && (
            <Seleccion
              nombre="categoria"
              etiqueta="Categoría"
              valor={sp.categoria}
              todos="Todas"
              opciones={categorias.map((c) => ({ valor: c.id, texto: c.name }))}
            />
          )}
        </Filtros>
        {id === "valorizado" && <ReporteValorizado d={datos as Valorizado} />}
        {id === "rotacion" && <ReporteRotacion d={datos as Rotacion} />}
        {id === "rentabilidad" && (
          <ReporteRentabilidad d={datos as Rentabilidad} />
        )}
        {id === "compras" && <ReporteCompras d={datos as HistorialCompras} />}
        {id === "ventas" && <ReporteVentas d={datos as HistorialVentas} />}
      </Caja>
    </Pagina>
  );
}

function Resumen({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-3 border-b p-3 sm:p-4 lg:grid-cols-4">
      {children}
    </div>
  );
}

function ReporteValorizado({ d }: { d: Valorizado }) {
  type F = Valorizado["items"][number];
  const columnas: Columna<F>[] = [
    {
      titulo: "Referencia",
      movil: "titulo",
      celda: (f) => (
        <span>
          {f.reference} <span className="font-normal">{f.name}</span>
        </span>
      ),
    },
    { titulo: "Categoría", celda: (f) => f.category },
    { titulo: "Existencia", numero: true, celda: (f) => numero(f.units) },
    { titulo: "Comprometidas", numero: true, celda: (f) => numero(f.reserved) },
    { titulo: "Costo prom.", numero: true, celda: (f) => precio(f.avgCost) },
    {
      titulo: "Valor",
      numero: true,
      celda: (f) => <strong>{precio(f.value)}</strong>,
    },
    {
      titulo: "% del total",
      numero: true,
      celda: (f) => porcentaje((f.value / Math.max(1, d.total.value)) * 100),
    },
  ];
  return (
    <>
      <Resumen>
        <Cifra
          titulo="Valor del inventario"
          valor={precioCorto(d.total.value)}
          detalle={`${numero(d.total.units)} prendas`}
        />
        {d.byCategory.slice(0, 3).map((c) => (
          <Cifra
            key={c.category}
            titulo={c.category}
            valor={precioCorto(c.value)}
            detalle={`${numero(c.units)} prendas · ${porcentaje((c.value / Math.max(1, d.total.value)) * 100)}`}
          />
        ))}
      </Resumen>
      {d.items.length === 0 ? (
        <Vacio titulo="No hay existencias con esos filtros." />
      ) : (
        <Tabla
          etiqueta="Inventario valorizado"
          columnas={columnas}
          filas={d.items}
          clave={(f) => f.productId}
          enlace={(f) => `/productos/${f.productId}`}
          pie={[
            "Total",
            "",
            numero(d.total.units),
            numero(d.total.reserved),
            "",
            precio(d.total.value),
            "100 %",
          ]}
        />
      )}
    </>
  );
}

function ReporteRotacion({ d }: { d: Rotacion }) {
  type F = Rotacion["items"][number];
  const tono = (c: string) =>
    (c === "Alta"
      ? "exito"
      : c === "Media"
        ? "primario"
        : c === "Baja"
          ? "aviso"
          : "neutro") as "exito" | "primario" | "aviso" | "neutro";
  const vendidas = d.items.reduce((s, f) => s + f.sold, 0);
  const columnas: Columna<F>[] = [
    {
      titulo: "Referencia",
      movil: "titulo",
      celda: (f) => (
        <span>
          {f.reference} <span className="font-normal">{f.name}</span>
        </span>
      ),
    },
    {
      titulo: "Stock inicial",
      numero: true,
      celda: (f) => numero(f.startStock),
    },
    { titulo: "Vendidas", numero: true, celda: (f) => numero(f.sold) },
    { titulo: "Stock final", numero: true, celda: (f) => numero(f.endStock) },
    {
      titulo: "Rotación",
      numero: true,
      celda: (f) => (
        <strong>
          {f.rotation.toLocaleString("es-PE", { minimumFractionDigits: 2 })}
        </strong>
      ),
    },
    {
      titulo: "Días de stock",
      numero: true,
      celda: (f) => (f.daysOfStock === null ? "—" : numero(f.daysOfStock)),
    },
    {
      titulo: "Clase",
      celda: (f) => <Insignia tono={tono(f.class)}>{f.class}</Insignia>,
    },
  ];
  return (
    <>
      <Resumen>
        <Cifra
          titulo="Periodo"
          valor={`${d.period.days} días`}
          detalle={`${fecha(`${d.period.desde}T12:00:00Z`)} al ${fecha(`${d.period.hasta}T12:00:00Z`)}`}
        />
        <Cifra
          titulo="Prendas vendidas"
          valor={numero(vendidas)}
          detalle={`${numero(Math.round(vendidas / d.period.days))} por día`}
        />
        <Cifra
          titulo="Rotación alta"
          valor={d.items.filter((f) => f.class === "Alta").length}
          detalle="referencias: stock para 45 días o menos"
          tono="exito"
        />
        <Cifra
          titulo="Rotación baja"
          valor={
            d.items.filter(
              (f) => f.class === "Baja" || f.class === "Sin ventas",
            ).length
          }
          detalle="referencias: más de 120 días de stock"
          tono="aviso"
        />
      </Resumen>
      <Tabla
        etiqueta="Rotación por referencia"
        columnas={columnas}
        filas={d.items}
        clave={(f) => f.productId}
        enlace={(f) => `/productos/${f.productId}`}
      />
    </>
  );
}

function ReporteRentabilidad({ d }: { d: Rentabilidad }) {
  type F = Rentabilidad["items"][number];
  const columnas: Columna<F>[] = [
    {
      titulo: "Referencia",
      movil: "titulo",
      celda: (f) => (
        <span>
          {f.reference} <span className="font-normal">{f.name}</span>
        </span>
      ),
    },
    { titulo: "Prendas", numero: true, celda: (f) => numero(f.units) },
    { titulo: "Precio prom.", numero: true, celda: (f) => precio(f.avgPrice) },
    { titulo: "Venta neta", numero: true, celda: (f) => precio(f.revenue) },
    { titulo: "Costo", numero: true, celda: (f) => precio(f.cost) },
    {
      titulo: "Margen",
      numero: true,
      celda: (f) => <strong>{precio(f.margin)}</strong>,
    },
    {
      titulo: "Margen %",
      numero: true,
      celda: (f) => (
        <span className={cn(f.marginPct < 25 && "text-aviso")}>
          {porcentaje(f.marginPct)}
        </span>
      ),
    },
  ];
  return (
    <>
      <Resumen>
        <Cifra
          titulo="Venta neta"
          valor={precioCorto(d.total.revenue)}
          detalle={`${numero(d.total.units)} prendas despachadas`}
        />
        <Cifra
          titulo="Costo de lo vendido"
          valor={precioCorto(d.total.cost)}
          detalle="al costo promedio del despacho"
        />
        <Cifra
          titulo="Margen"
          valor={precioCorto(d.total.margin)}
          tono="exito"
          detalle={porcentaje(d.total.marginPct)}
        />
        <Cifra
          titulo="Mejor margen"
          valor={d.items[0]?.reference ?? "—"}
          detalle={
            d.items[0]
              ? `${precioCorto(d.items[0].margin)} · ${porcentaje(d.items[0].marginPct)}`
              : undefined
          }
        />
      </Resumen>
      {d.items.length === 0 ? (
        <Vacio titulo="No hubo despachos en el periodo." />
      ) : (
        <Tabla
          etiqueta="Rentabilidad por referencia"
          columnas={columnas}
          filas={d.items}
          clave={(f) => f.productId}
          enlace={(f) => `/productos/${f.productId}`}
          pie={[
            "Total",
            numero(d.total.units),
            "",
            precio(d.total.revenue),
            precio(d.total.cost),
            precio(d.total.margin),
            porcentaje(d.total.marginPct),
          ]}
        />
      )}
    </>
  );
}

function ReporteCompras({ d }: { d: HistorialCompras }) {
  type F = HistorialCompras["items"][number];
  const columnas: Columna<F>[] = [
    {
      titulo: "Compra",
      movil: "titulo",
      celda: (f) => (
        <span>
          {f.code}
          <span className="font-normal"> · {f.supplier}</span>
        </span>
      ),
    },
    { titulo: "Recibida", celda: (f) => fechaHora(f.receivedAt) },
    { titulo: "Bodega", celda: (f) => f.warehouse },
    { titulo: "Prendas", numero: true, celda: (f) => numero(f.units) },
    { titulo: "Mercadería", numero: true, celda: (f) => precio(f.subtotal) },
    { titulo: "Gastos", numero: true, celda: (f) => precio(f.expenses) },
    {
      titulo: "Total",
      numero: true,
      celda: (f) => <strong>{precio(f.total)}</strong>,
    },
  ];
  return (
    <>
      <Resumen>
        <Cifra titulo="Compras recibidas" valor={d.items.length} />
        <Cifra titulo="Prendas" valor={numero(d.total.units)} />
        <Cifra
          titulo="Gastos adicionales"
          valor={precioCorto(d.total.expenses)}
          detalle={`${porcentaje((d.total.expenses / Math.max(1, d.total.subtotal)) * 100)} de la mercadería`}
        />
        <Cifra titulo="Total comprado" valor={precioCorto(d.total.total)} />
      </Resumen>
      {d.items.length === 0 ? (
        <Vacio titulo="No se recibieron compras en el periodo." />
      ) : (
        <Tabla
          etiqueta="Historial de compras"
          columnas={columnas}
          filas={d.items}
          clave={(f) => f.id}
          enlace={(f) => `/compras/${f.id}`}
          pie={[
            "Total",
            "",
            "",
            numero(d.total.units),
            precio(d.total.subtotal),
            precio(d.total.expenses),
            precio(d.total.total),
          ]}
        />
      )}
    </>
  );
}

function ReporteVentas({ d }: { d: HistorialVentas }) {
  type F = HistorialVentas["items"][number];
  const columnas: Columna<F>[] = [
    {
      titulo: "Pedido",
      movil: "titulo",
      celda: (f) => (
        <span>
          {f.code}
          <span className="font-normal"> · {f.customer}</span>
        </span>
      ),
    },
    { titulo: "Fecha", celda: (f) => fecha(f.createdAt) },
    {
      titulo: "Estado",
      celda: (f) => (
        <Insignia
          tono={
            f.status === "Pendiente"
              ? "aviso"
              : f.status === "Despachado"
                ? "exito"
                : "neutro"
          }
        >
          {f.status}
        </Insignia>
      ),
    },
    { titulo: "Prendas", numero: true, celda: (f) => numero(f.units) },
    {
      titulo: "Descuento",
      numero: true,
      celda: (f) => (f.discount ? precio(f.discount) : "—"),
    },
    {
      titulo: "Total",
      numero: true,
      celda: (f) => <strong>{precio(f.total)}</strong>,
    },
    {
      titulo: "Margen",
      numero: true,
      celda: (f) => (f.margin === null ? "—" : precio(f.margin)),
    },
  ];
  const despachados = d.items.filter((f) => f.status === "Despachado");
  return (
    <>
      <Resumen>
        <Cifra
          titulo="Pedidos"
          valor={d.items.filter((f) => f.status !== "Anulado").length}
          detalle={`${d.items.filter((f) => f.status === "Anulado").length} anulados (no suman)`}
        />
        <Cifra titulo="Prendas" valor={numero(d.total.units)} />
        <Cifra
          titulo="Ventas"
          valor={precioCorto(d.total.total)}
          detalle={`Descuentos ${precioCorto(d.total.discount)}`}
        />
        <Cifra
          titulo="Margen despachado"
          valor={precioCorto(
            despachados.reduce((s, f) => s + (f.margin ?? 0), 0),
          )}
          tono="exito"
          detalle={`${despachados.length} pedidos despachados`}
        />
      </Resumen>
      {d.items.length === 0 ? (
        <Vacio titulo="No hubo pedidos en el periodo." />
      ) : (
        <Tabla
          etiqueta="Historial de ventas"
          columnas={columnas}
          filas={d.items}
          clave={(f) => f.id}
          enlace={(f) => `/ventas/${f.id}`}
          pie={[
            "Total",
            "",
            "",
            numero(d.total.units),
            precio(d.total.discount),
            precio(d.total.total),
            "",
          ]}
        />
      )}
    </>
  );
}
