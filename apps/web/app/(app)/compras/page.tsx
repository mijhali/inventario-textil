import { Plus } from "lucide-react";
import Link from "next/link";
import {
  Fecha,
  Filtros,
  Paginacion,
  Seleccion,
} from "@/components/app/filtros";
import { EstadoDeCompra } from "@/components/app/insignias";
import { Caja, Encabezado, Pagina, Vacio } from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { Button } from "@/components/ui/button";
import {
  codigoCompra,
  ESTADOS_COMPRA,
  fecha,
  numero,
  precio,
} from "@/lib/formato";
import { api, consulta, exigir, puede } from "@/lib/sesion";
import type {
  CompraEnLista,
  EstadoCompra,
  Pagina as PaginaDe,
  Proveedor,
} from "@/lib/tipos";

export const metadata = { title: "Compras" };

export default async function PaginaCompras({
  searchParams,
}: PageProps<"/compras">) {
  const usuario = await exigir(["PURCHASES", "VIEW"], ["INVENTORY", "EDIT"]);
  const sp = (await searchParams) as Record<string, string | undefined>;
  const params = {
    estado: sp.estado,
    proveedor: sp.proveedor,
    desde: sp.desde,
    hasta: sp.hasta,
    pagina: sp.pagina,
  };
  const [d, proveedores] = await Promise.all([
    api<PaginaDe<CompraEnLista>>(
      `/purchases${consulta({ ...params, porPagina: 25 })}`,
    ),
    puede(usuario, "PURCHASES")
      ? api<Proveedor[]>("/suppliers")
      : Promise.resolve([]),
  ]);

  const columnas: Columna<CompraEnLista>[] = [
    {
      titulo: "Compra",
      movil: "titulo",
      celda: (c) => (
        <span>
          {codigoCompra(c.number)}
          <span className="font-normal md:hidden"> · {c.supplier.name}</span>
        </span>
      ),
    },
    { titulo: "Proveedor", movil: "oculta", celda: (c) => c.supplier.name },
    { titulo: "Estado", celda: (c) => <EstadoDeCompra estado={c.status} /> },
    { titulo: "Registrada", celda: (c) => fecha(c.createdAt) },
    {
      titulo: "Recibida",
      celda: (c) => (c.receivedAt ? fecha(c.receivedAt) : "—"),
    },
    { titulo: "Bodega", celda: (c) => c.warehouse.code },
    { titulo: "Prendas", numero: true, celda: (c) => numero(c.units) },
    {
      titulo: "Gastos",
      numero: true,
      celda: (c) => (c.expensesTotal ? precio(c.expensesTotal) : "—"),
    },
    {
      titulo: "Total",
      numero: true,
      celda: (c) => <strong>{precio(c.subtotal + c.expensesTotal)}</strong>,
    },
  ];

  return (
    <Pagina ancha>
      <Encabezado
        titulo="Compras"
        descripcion="Pedidos a proveedores. Al recibirlos suben el stock y se recalcula el costo promedio."
      >
        {puede(usuario, "PURCHASES", "EDIT") && (
          <Button asChild>
            <Link href="/compras/nueva">
              <Plus aria-hidden="true" /> Nueva compra
            </Link>
          </Button>
        )}
      </Encabezado>
      <Caja>
        <Filtros limpiar="/compras">
          <Seleccion
            nombre="estado"
            etiqueta="Estado"
            valor={sp.estado}
            opciones={(Object.keys(ESTADOS_COMPRA) as EstadoCompra[]).map(
              (e) => ({ valor: e, texto: ESTADOS_COMPRA[e] }),
            )}
          />
          {proveedores.length > 0 && (
            <Seleccion
              nombre="proveedor"
              etiqueta="Proveedor"
              valor={sp.proveedor}
              className="sm:w-56"
              opciones={proveedores.map((p) => ({
                valor: p.id,
                texto: p.name,
              }))}
            />
          )}
          <Fecha nombre="desde" etiqueta="Desde" valor={sp.desde} />
          <Fecha nombre="hasta" etiqueta="Hasta" valor={sp.hasta} />
        </Filtros>
        {d.items.length === 0 ? (
          <Vacio titulo="No hay compras con esos filtros." />
        ) : (
          <Tabla
            etiqueta="Compras"
            columnas={columnas}
            filas={d.items}
            clave={(c) => c.id}
            enlace={(c) => `/compras/${c.id}`}
          />
        )}
        <Paginacion
          pagina={d.pagina}
          paginas={d.paginas}
          total={d.total}
          base="/compras"
          params={params}
        />
      </Caja>
    </Pagina>
  );
}
