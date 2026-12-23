import { Encabezado, Pagina } from "@/components/app/pagina";
import { FormularioPedido } from "@/components/ventas/formulario-pedido";
import { api, exigir } from "@/lib/sesion";
import type { Bodega, Cliente } from "@/lib/tipos";

export const metadata = { title: "Nuevo pedido" };

export default async function NuevoPedido() {
  await exigir(["SALES", "EDIT"]);
  const [bodegas, clientes] = await Promise.all([
    api<Bodega[]>("/warehouses"),
    api<Cliente[]>("/customers"),
  ]);
  return (
    <Pagina>
      <Encabezado
        titulo="Nuevo pedido"
        volver={{ href: "/ventas", texto: "Pedidos" }}
        descripcion="Los precios salen de la lista del cliente y del volumen por referencia."
      />
      <FormularioPedido bodegas={bodegas} clientes={clientes} />
    </Pagina>
  );
}
