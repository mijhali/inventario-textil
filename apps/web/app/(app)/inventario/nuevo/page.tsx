import { Encabezado, Pagina } from "@/components/app/pagina";
import { FormularioOperacion } from "@/components/inventario/formulario-operacion";
import { api, exigir } from "@/lib/sesion";
import type { Bodega } from "@/lib/tipos";

export const metadata = { title: "Registrar movimiento" };

export default async function NuevoMovimiento({
  searchParams,
}: PageProps<"/inventario/nuevo">) {
  await exigir(["INVENTORY", "EDIT"]);
  const { tipo } = (await searchParams) as { tipo?: string };
  const bodegas = await api<Bodega[]>("/warehouses");
  return (
    <Pagina>
      <Encabezado
        titulo="Registrar movimiento"
        volver={{ href: "/inventario/movimientos", texto: "Movimientos" }}
        descripcion="Las compras y los despachos mueven el stock solos; aquí van los demás casos."
      />
      <FormularioOperacion bodegas={bodegas} tipoInicial={tipo} />
    </Pagina>
  );
}
