import { Encabezado, Pagina } from "@/components/app/pagina";
import { FormularioProducto } from "@/components/productos/formulario-producto";
import { api, exigir } from "@/lib/sesion";
import type { Categoria } from "@/lib/tipos";

export const metadata = { title: "Nueva referencia" };

export default async function NuevaReferencia() {
  await exigir(["PRODUCTS", "EDIT"]);
  const categorias = await api<Categoria[]>("/categories");
  return (
    <Pagina>
      <Encabezado
        titulo="Nueva referencia"
        volver={{ href: "/productos", texto: "Productos" }}
        descripcion="Se crea una variante por cada combinación de talla y color, con su SKU."
      />
      <FormularioProducto categorias={categorias} />
    </Pagina>
  );
}
