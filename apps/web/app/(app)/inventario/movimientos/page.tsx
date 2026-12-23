import Link from "next/link";
import {
  Buscar,
  Fecha,
  Filtros,
  Paginacion,
  Seleccion,
} from "@/components/app/filtros";
import { Cantidad, TipoDeMovimiento } from "@/components/app/insignias";
import { Caja, Encabezado, Pagina, Vacio } from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { AvisoUrl } from "@/components/app/aviso-url";
import { Button } from "@/components/ui/button";
import {
  codigoCompra,
  codigoPedido,
  fechaHora,
  MOVIMIENTOS,
  precio,
} from "@/lib/formato";
import { api, consulta, exigir, puede } from "@/lib/sesion";
import type {
  Bodega,
  Movimiento,
  Pagina as PaginaDe,
  TipoMovimiento,
} from "@/lib/tipos";

export const metadata = { title: "Movimientos" };

export default async function PaginaMovimientos({
  searchParams,
}: PageProps<"/inventario/movimientos">) {
  const usuario = await exigir(["INVENTORY", "VIEW"]);
  const sp = (await searchParams) as Record<string, string | undefined>;
  const params = {
    buscar: sp.buscar,
    tipo: sp.tipo,
    bodega: sp.bodega,
    desde: sp.desde,
    hasta: sp.hasta,
    pagina: sp.pagina,
  };
  const [d, bodegas] = await Promise.all([
    api<PaginaDe<Movimiento>>(
      `/inventory/movements${consulta({ ...params, porPagina: 40 })}`,
    ),
    api<Bodega[]>("/warehouses"),
  ]);
  const verCostos = puede(usuario, "REPORTS") || puede(usuario, "PURCHASES");

  const columnas: Columna<Movimiento>[] = [
    {
      titulo: "Fecha",
      celda: (m) => (
        <span className="whitespace-nowrap">{fechaHora(m.createdAt)}</span>
      ),
    },
    { titulo: "Tipo", celda: (m) => <TipoDeMovimiento tipo={m.type} /> },
    {
      titulo: "Prenda",
      movil: "titulo",
      celda: (m) => (
        <span>
          {m.variant.product.reference} {m.variant.product.name}
          <span className="block text-xs font-normal text-muted-foreground">
            {m.variant.color} · talla {m.variant.size} ·{" "}
            <span className="font-mono">{m.variant.sku}</span>
          </span>
        </span>
      ),
    },
    { titulo: "Bodega", celda: (m) => m.warehouse.code },
    {
      titulo: "Cantidad",
      numero: true,
      celda: (m) => <Cantidad n={m.quantity} />,
    },
    { titulo: "Queda", numero: true, celda: (m) => m.balanceAfter },
    ...(verCostos
      ? [
          {
            titulo: "Costo unit.",
            numero: true,
            celda: (m: Movimiento) => precio(m.unitCost),
          },
        ]
      : []),
    {
      titulo: "Detalle",
      celda: (m) => (
        <span className="text-muted-foreground">
          {m.purchase ? (
            <Link
              className="text-primary hover:underline"
              href={`/compras/${m.purchase.id}`}
            >
              {codigoCompra(m.purchase.number)}
            </Link>
          ) : m.order ? (
            <Link
              className="text-primary hover:underline"
              href={`/ventas/${m.order.id}`}
            >
              {codigoPedido(m.order.number)}
            </Link>
          ) : null}{" "}
          {m.purchase || m.order ? m.note.split(" · ")[1] : m.note}
          <span className="block text-xs">{m.user?.name}</span>
        </span>
      ),
    },
  ];

  return (
    <Pagina ancha>
      <AvisoUrl
        parametro="registrado"
        mensaje="Movimiento registrado. Ya se ve en el historial."
      />
      <Encabezado
        titulo="Movimientos"
        descripcion="Historial de cada entrada y salida de prendas. No se edita ni se borra."
      >
        {puede(usuario, "INVENTORY", "EDIT") && (
          <Button asChild>
            <Link href="/inventario/nuevo">Registrar movimiento</Link>
          </Button>
        )}
      </Encabezado>
      <Caja>
        <Filtros limpiar="/inventario/movimientos">
          <Buscar valor={sp.buscar} placeholder="SKU, prenda o motivo" />
          <Seleccion
            nombre="tipo"
            etiqueta="Tipo"
            valor={sp.tipo}
            opciones={(Object.keys(MOVIMIENTOS) as TipoMovimiento[]).map(
              (t) => ({ valor: t, texto: MOVIMIENTOS[t] }),
            )}
          />
          <Seleccion
            nombre="bodega"
            etiqueta="Bodega"
            valor={sp.bodega}
            todos="Las dos"
            opciones={bodegas.map((w) => ({ valor: w.id, texto: w.name }))}
          />
          <Fecha nombre="desde" etiqueta="Desde" valor={sp.desde} />
          <Fecha nombre="hasta" etiqueta="Hasta" valor={sp.hasta} />
        </Filtros>
        {d.items.length === 0 ? (
          <Vacio titulo="No hay movimientos con esos filtros." />
        ) : (
          <Tabla
            etiqueta="Movimientos"
            columnas={columnas}
            filas={d.items}
            clave={(m) => m.id}
          />
        )}
        <Paginacion
          pagina={d.pagina}
          paginas={d.paginas}
          total={d.total}
          base="/inventario/movimientos"
          params={params}
        />
      </Caja>
    </Pagina>
  );
}
