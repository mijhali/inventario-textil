import { Encabezado, Pagina } from "@/components/app/pagina";
import { FormularioCompra } from "@/components/compras/formulario-compra";
import { api, exigir } from "@/lib/sesion";
import type { Bodega, Proveedor } from "@/lib/tipos";

export const metadata = { title: "Nueva compra" };

export default async function NuevaCompra() {
  await exigir(["PURCHASES", "EDIT"]);
  const [bodegas, proveedores] = await Promise.all([
    api<Bodega[]>("/warehouses"),
    api<Proveedor[]>("/suppliers"),
  ]);
  return (
    <Pagina>
      <Encabezado
        titulo="Nueva compra"
        volver={{ href: "/compras", texto: "Compras" }}
        descripcion="Se registra como «por recibir». El stock y el costo cambian cuando bodega la recibe."
      />
      <FormularioCompra bodegas={bodegas} proveedores={proveedores} />
    </Pagina>
  );
}
