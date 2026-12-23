import { Caja, Encabezado, Pagina } from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { DialogoCliente } from "@/components/ventas/dialogo-cliente";
import { fecha, precioCorto } from "@/lib/formato";
import { api, exigir, puede } from "@/lib/sesion";
import type { Cliente, ListaPrecios } from "@/lib/tipos";

export const metadata = { title: "Clientes" };

export default async function PaginaClientes() {
  const usuario = await exigir(["SALES", "VIEW"]);
  const [clientes, listas] = await Promise.all([
    api<Cliente[]>("/customers"),
    api<ListaPrecios[]>("/price-lists"),
  ]);
  const editar = puede(usuario, "SALES", "EDIT");
  const opciones = listas.map((l) => ({ id: l.id, name: l.name }));
  const columnas: Columna<Cliente>[] = [
    {
      titulo: "Cliente",
      movil: "titulo",
      celda: (c) => (
        <span>
          {c.name}
          <span className="block text-xs font-normal text-muted-foreground">
            {c.document.length === 11 ? "RUC" : "DNI"} {c.document}
          </span>
        </span>
      ),
    },
    { titulo: "Ciudad", celda: (c) => c.city || "—" },
    { titulo: "Lista", celda: (c) => c.priceList.name },
    {
      titulo: "Descuento",
      numero: true,
      celda: (c) => (c.discount ? `${c.discount} %` : "—"),
    },
    { titulo: "Pendientes", numero: true, celda: (c) => c.pendingCount || "—" },
    {
      titulo: "Comprado",
      numero: true,
      celda: (c) => precioCorto(c.salesTotal),
    },
    {
      titulo: "Último pedido",
      celda: (c) => (c.lastOrder ? fecha(c.lastOrder) : "—"),
    },
    ...(editar
      ? [
          {
            titulo: "",
            celda: (c: Cliente) => (
              <DialogoCliente cliente={c} listas={opciones} />
            ),
          },
        ]
      : []),
  ];
  return (
    <Pagina ancha>
      <Encabezado
        titulo="Clientes"
        descripcion="Boutiques, tiendas y distribuidores. Cada uno compra con una lista de precios."
      >
        {editar && <DialogoCliente listas={opciones} />}
      </Encabezado>
      <Caja>
        <Tabla
          etiqueta="Clientes"
          columnas={columnas}
          filas={clientes}
          clave={(c) => c.id}
        />
      </Caja>
    </Pagina>
  );
}
