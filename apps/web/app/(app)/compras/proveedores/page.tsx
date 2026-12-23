import { DialogoProveedor } from "@/components/compras/dialogo-proveedor";
import { Caja, Encabezado, Pagina } from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { fecha, precioCorto } from "@/lib/formato";
import { api, exigir, puede } from "@/lib/sesion";
import type { Proveedor } from "@/lib/tipos";

export const metadata = { title: "Proveedores" };

export default async function PaginaProveedores() {
  const usuario = await exigir(["PURCHASES", "VIEW"]);
  const proveedores = await api<Proveedor[]>("/suppliers");
  const editar = puede(usuario, "PURCHASES", "EDIT");
  const columnas: Columna<Proveedor>[] = [
    {
      titulo: "Proveedor",
      movil: "titulo",
      celda: (p) => (
        <span>
          {p.name}
          <span className="block text-xs font-normal text-muted-foreground">
            RUC {p.ruc}
          </span>
        </span>
      ),
    },
    { titulo: "Ciudad", celda: (p) => p.city || "—" },
    {
      titulo: "Contacto",
      celda: (p) => (
        <span>
          {p.contact || "—"}
          <span className="block text-xs text-muted-foreground">
            {[p.phone, p.email].filter(Boolean).join(" · ")}
          </span>
        </span>
      ),
    },
    {
      titulo: "Compras recibidas",
      numero: true,
      celda: (p) => p.purchaseCount,
    },
    {
      titulo: "Comprado",
      numero: true,
      celda: (p) => precioCorto(p.purchasedTotal),
    },
    {
      titulo: "Última",
      celda: (p) => (p.lastPurchase ? fecha(p.lastPurchase) : "—"),
    },
    ...(editar
      ? [
          {
            titulo: "",
            celda: (p: Proveedor) => <DialogoProveedor proveedor={p} />,
          },
        ]
      : []),
  ];
  return (
    <Pagina ancha>
      <Encabezado
        titulo="Proveedores"
        descripcion="Talleres y fábricas que abastecen a la distribuidora."
      >
        {editar && <DialogoProveedor />}
      </Encabezado>
      <Caja>
        <Tabla
          etiqueta="Proveedores"
          columnas={columnas}
          filas={proveedores}
          clave={(p) => p.id}
        />
      </Caja>
    </Pagina>
  );
}
