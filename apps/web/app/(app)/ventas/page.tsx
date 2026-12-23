import { Plus } from "lucide-react";
import Link from "next/link";
import { Buscar, Fecha, Filtros, Paginacion } from "@/components/app/filtros";
import { EstadoDePedido } from "@/components/app/insignias";
import { Caja, Encabezado, Pagina, Vacio } from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { Button } from "@/components/ui/button";
import { codigoPedido, fecha, numero, precio } from "@/lib/formato";
import { api, consulta, exigir, puede } from "@/lib/sesion";
import type { EstadoPedido, PedidoEnLista, Pedidos } from "@/lib/tipos";
import { cn } from "@/lib/utils";

export const metadata = { title: "Pedidos" };

const PESTANAS: { valor?: EstadoPedido; texto: string }[] = [
  { texto: "Todos" },
  { valor: "PENDING", texto: "Pendientes" },
  { valor: "DISPATCHED", texto: "Despachados" },
  { valor: "CANCELLED", texto: "Anulados" },
];

export default async function PaginaPedidos({
  searchParams,
}: PageProps<"/ventas">) {
  const usuario = await exigir(["SALES", "VIEW"], ["INVENTORY", "VIEW"]);
  const sp = (await searchParams) as Record<string, string | undefined>;
  const params = {
    estado: sp.estado,
    buscar: sp.buscar,
    desde: sp.desde,
    hasta: sp.hasta,
    pagina: sp.pagina,
  };
  const d = await api<Pedidos>(
    `/orders${consulta({ ...params, porPagina: 25 })}`,
  );
  const total = Object.values(d.counts).reduce((s, n) => s + (n ?? 0), 0);

  const columnas: Columna<PedidoEnLista>[] = [
    {
      titulo: "Pedido",
      movil: "titulo",
      celda: (o) => (
        <span>
          {codigoPedido(o.number)}
          <span className="font-normal md:hidden"> · {o.customer.name}</span>
        </span>
      ),
    },
    {
      titulo: "Cliente",
      movil: "oculta",
      celda: (o) => (
        <span>
          {o.customer.name}
          <span className="block text-xs text-muted-foreground">
            {o.customer.city}
          </span>
        </span>
      ),
    },
    { titulo: "Estado", celda: (o) => <EstadoDePedido estado={o.status} /> },
    { titulo: "Fecha", celda: (o) => fecha(o.createdAt) },
    { titulo: "Bodega", celda: (o) => o.warehouse.code },
    { titulo: "Prendas", numero: true, celda: (o) => numero(o.units) },
    {
      titulo: "Total",
      numero: true,
      celda: (o) => <strong>{precio(o.total)}</strong>,
    },
  ];

  const pestana = (valor?: EstadoPedido) =>
    `/ventas${consulta({ estado: valor, buscar: sp.buscar, desde: sp.desde, hasta: sp.hasta })}`;

  return (
    <Pagina ancha>
      <Encabezado
        titulo="Pedidos"
        descripcion="Un pedido pendiente compromete sus prendas en la bodega hasta que se despacha o se anula."
      >
        {puede(usuario, "SALES", "EDIT") && (
          <Button asChild>
            <Link href="/ventas/nuevo">
              <Plus aria-hidden="true" /> Nuevo pedido
            </Link>
          </Button>
        )}
      </Encabezado>
      <Caja>
        <nav
          aria-label="Estado"
          className="flex gap-1 overflow-x-auto border-b px-3 pt-2"
        >
          {PESTANAS.map((p) => {
            const activa = (sp.estado ?? "") === (p.valor ?? "");
            const n = p.valor ? (d.counts[p.valor] ?? 0) : total;
            return (
              <Link
                key={p.texto}
                href={pestana(p.valor)}
                aria-current={activa ? "page" : undefined}
                className={cn(
                  "-mb-px flex items-center gap-2 border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground",
                  activa && "border-primary text-foreground",
                )}
              >
                {p.texto}
                <span
                  className={cn(
                    "rounded-full bg-muted px-2 text-xs tabular-nums",
                    p.valor === "PENDING" &&
                      n > 0 &&
                      "bg-aviso/15 text-[oklch(0.45_0.12_60)]",
                  )}
                >
                  {n}
                </span>
              </Link>
            );
          })}
        </nav>
        <Filtros
          limpiar={sp.estado ? `/ventas?estado=${sp.estado}` : "/ventas"}
        >
          {sp.estado && <input type="hidden" name="estado" value={sp.estado} />}
          <Buscar valor={sp.buscar} placeholder="Cliente o número (P-0042)" />
          <Fecha nombre="desde" etiqueta="Desde" valor={sp.desde} />
          <Fecha nombre="hasta" etiqueta="Hasta" valor={sp.hasta} />
        </Filtros>
        {d.items.length === 0 ? (
          <Vacio titulo="No hay pedidos con esos filtros." />
        ) : (
          <Tabla
            etiqueta="Pedidos"
            columnas={columnas}
            filas={d.items}
            clave={(o) => o.id}
            enlace={(o) => `/ventas/${o.id}`}
          />
        )}
        <Paginacion
          pagina={d.pagina}
          paginas={d.paginas}
          total={d.total}
          base="/ventas"
          params={params}
        />
      </Caja>
    </Pagina>
  );
}
