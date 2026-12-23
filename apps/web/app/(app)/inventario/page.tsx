import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import {
  Buscar,
  CampoFiltro,
  Filtros,
  Paginacion,
  Seleccion,
} from "@/components/app/filtros";
import {
  Caja,
  Cifra,
  Encabezado,
  Pagina,
  Vacio,
} from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { Button } from "@/components/ui/button";
import { numero, precio, precioCorto } from "@/lib/formato";
import { api, consulta, exigir, puede } from "@/lib/sesion";
import type { Categoria, Existencias, FilaStock } from "@/lib/tipos";
import { cn } from "@/lib/utils";

export const metadata = { title: "Existencias" };

export default async function PaginaExistencias({
  searchParams,
}: PageProps<"/inventario">) {
  const usuario = await exigir(
    ["INVENTORY", "VIEW"],
    ["SALES", "VIEW"],
    ["PURCHASES", "VIEW"],
  );
  const sp = (await searchParams) as Record<string, string | undefined>;
  const params = {
    buscar: sp.buscar,
    categoria: sp.categoria,
    bodega: sp.bodega,
    alerta: sp.alerta,
    pagina: sp.pagina,
  };
  const [d, categorias] = await Promise.all([
    api<Existencias>(
      `/inventory/stock${consulta({ ...params, porPagina: 50 })}`,
    ),
    api<Categoria[]>("/categories"),
  ]);
  const verCostos = puede(usuario, "REPORTS") || puede(usuario, "PURCHASES");

  const columnas: Columna<FilaStock>[] = [
    {
      titulo: "Prenda",
      movil: "titulo",
      celda: (f) => (
        <span>
          <Link href={`/productos/${f.product.id}`} className="hover:underline">
            {f.product.reference} {f.product.name}
          </Link>
          <span className="block text-xs font-normal text-muted-foreground">
            {f.color} · talla {f.size} ·{" "}
            <span className="font-mono">{f.sku}</span>
          </span>
        </span>
      ),
    },
    ...d.warehouses
      .filter((w) => !sp.bodega || w.id === sp.bodega)
      .map((w) => ({
        titulo: w.code,
        numero: true,
        celda: (f: FilaStock) =>
          f.warehouses.find((x) => x.warehouseId === w.id)?.onHand ?? 0,
      })),
    {
      titulo: "Comprometidas",
      numero: true,
      celda: (f) => (f.reserved ? numero(f.reserved) : "—"),
    },
    {
      titulo: "Disponible",
      numero: true,
      celda: (f) => (
        <span className={cn("font-semibold", f.lowStock && "text-aviso")}>
          {f.lowStock && (
            <AlertTriangle
              aria-label="Bajo el mínimo"
              className="mr-1 inline size-3.5 align-[-2px]"
            />
          )}
          {numero(f.available)}
        </span>
      ),
    },
    { titulo: "Mínimo", numero: true, celda: (f) => f.minStock },
    ...(verCostos
      ? [
          {
            titulo: "Costo prom.",
            numero: true,
            celda: (f: FilaStock) => precio(f.avgCost),
          },
        ]
      : []),
  ];

  return (
    <Pagina ancha>
      <Encabezado
        titulo="Existencias"
        descripcion="Por variante y bodega. Disponible = existencia − comprometidas en pedidos pendientes."
      >
        {puede(usuario, "INVENTORY", "EDIT") && (
          <Button asChild>
            <Link href="/inventario/nuevo">Registrar movimiento</Link>
          </Button>
        )}
      </Encabezado>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra
          titulo="Existencia"
          valor={numero(d.totals.onHand)}
          detalle="prendas con estos filtros"
        />
        <Cifra
          titulo="Comprometidas"
          valor={numero(d.totals.reserved)}
          detalle="en pedidos pendientes"
        />
        <Cifra
          titulo="Disponibles"
          valor={numero(d.totals.available)}
          detalle={
            verCostos ? `Valor ${precioCorto(d.totals.value)}` : "para vender"
          }
        />
        <Link
          href={sp.alerta ? "/inventario" : "/inventario?alerta=1"}
          className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Cifra
            titulo="Bajo el mínimo"
            valor={numero(d.lowStockCount)}
            detalle={sp.alerta ? "Ver todas las variantes" : "Ver solo estas"}
            tono={d.lowStockCount ? "aviso" : undefined}
          />
        </Link>
      </div>

      <Caja>
        <Filtros limpiar="/inventario">
          <Buscar valor={sp.buscar} placeholder="Referencia, color o SKU" />
          <Seleccion
            nombre="categoria"
            etiqueta="Categoría"
            valor={sp.categoria}
            todos="Todas"
            opciones={categorias.map((c) => ({ valor: c.id, texto: c.name }))}
          />
          <Seleccion
            nombre="bodega"
            etiqueta="Bodega"
            valor={sp.bodega}
            todos="Las dos"
            opciones={d.warehouses.map((w) => ({ valor: w.id, texto: w.name }))}
          />
          <CampoFiltro etiqueta="Alertas" className="w-auto">
            <span className="flex h-11 items-center gap-2 text-sm text-foreground md:h-9">
              <input
                type="checkbox"
                name="alerta"
                value="1"
                defaultChecked={Boolean(sp.alerta)}
                className="size-4 accent-[var(--primary)]"
              />
              Solo bajo el mínimo
            </span>
          </CampoFiltro>
        </Filtros>
        {d.items.length === 0 ? (
          <Vacio titulo="No hay variantes con esos filtros." />
        ) : (
          <Tabla
            etiqueta="Existencias por variante"
            columnas={columnas}
            filas={d.items}
            clave={(f) => f.variantId}
            resaltar={(f) => f.lowStock}
          />
        )}
        <Paginacion
          pagina={d.pagina}
          paginas={d.paginas}
          total={d.total}
          base="/inventario"
          params={params}
        />
      </Caja>
    </Pagina>
  );
}
