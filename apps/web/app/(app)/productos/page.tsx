import { Plus } from "lucide-react";
import Link from "next/link";
import { Buscar, Filtros, Seleccion } from "@/components/app/filtros";
import { Insignia } from "@/components/app/insignias";
import { Caja, Encabezado, Pagina, Vacio } from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { Button } from "@/components/ui/button";
import { numero, precio } from "@/lib/formato";
import { api, consulta, exigir, puede } from "@/lib/sesion";
import type { Categoria, ProductoEnLista } from "@/lib/tipos";

export const metadata = { title: "Productos" };

export default async function PaginaProductos({
  searchParams,
}: PageProps<"/productos">) {
  const usuario = await exigir(["PRODUCTS", "VIEW"]);
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [productos, categorias] = await Promise.all([
    api<ProductoEnLista[]>(
      `/products${consulta({ buscar: sp.buscar, categoria: sp.categoria, estado: sp.estado })}`,
    ),
    api<Categoria[]>("/categories"),
  ]);
  const verCostos = puede(usuario, "REPORTS") || puede(usuario, "PURCHASES");

  const columnas: Columna<ProductoEnLista>[] = [
    { titulo: "Referencia", celda: (p) => p.reference, movil: "oculta" },
    {
      titulo: "Prenda",
      movil: "titulo",
      celda: (p) => (
        <span>
          <span className="md:hidden">{p.reference} · </span>
          {p.name} {!p.active && <Insignia tono="neutro">Inactiva</Insignia>}
          <span className="block text-xs font-normal text-muted-foreground">
            {p.colors.join(", ")} · tallas {p.sizes.join(", ")}
          </span>
        </span>
      ),
    },
    { titulo: "Categoría", celda: (p) => p.category.name },
    { titulo: "Variantes", celda: (p) => p.variantCount, numero: true },
    { titulo: "Existencia", celda: (p) => numero(p.onHand), numero: true },
    { titulo: "Disponible", celda: (p) => numero(p.available), numero: true },
    ...(verCostos
      ? [
          {
            titulo: "Costo prom.",
            celda: (p: ProductoEnLista) => precio(p.avgCost),
            numero: true,
          },
        ]
      : []),
    {
      titulo: "Mayorista desde",
      celda: (p) =>
        p.basePrices.find((b) => b.name === "Mayorista")
          ? precio(p.basePrices.find((b) => b.name === "Mayorista")!.price)
          : "—",
      numero: true,
    },
  ];

  return (
    <Pagina ancha>
      <Encabezado
        titulo="Productos"
        descripcion="Referencias con sus tallas y colores. Cada combinación es una variante con su SKU."
      >
        {puede(usuario, "PRODUCTS", "EDIT") && (
          <Button asChild>
            <Link href="/productos/nueva">
              <Plus aria-hidden="true" /> Nueva referencia
            </Link>
          </Button>
        )}
      </Encabezado>
      <Caja>
        <Filtros limpiar="/productos">
          <Buscar valor={sp.buscar} placeholder="Referencia, nombre o SKU" />
          <Seleccion
            nombre="categoria"
            etiqueta="Categoría"
            valor={sp.categoria}
            todos="Todas"
            opciones={categorias.map((c) => ({ valor: c.id, texto: c.name }))}
          />
          <Seleccion
            nombre="estado"
            etiqueta="Estado"
            valor={sp.estado}
            todos={null}
            opciones={[
              { valor: "activos", texto: "Activas" },
              { valor: "inactivos", texto: "Inactivas" },
              { valor: "todos", texto: "Todas" },
            ]}
          />
        </Filtros>
        {productos.length === 0 ? (
          <Vacio titulo="No hay referencias con esos filtros." />
        ) : (
          <Tabla
            etiqueta="Referencias"
            columnas={columnas}
            filas={productos}
            clave={(p) => p.id}
            enlace={(p) => `/productos/${p.id}`}
          />
        )}
      </Caja>
    </Pagina>
  );
}
