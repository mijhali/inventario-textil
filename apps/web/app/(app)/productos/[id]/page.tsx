import { Dato, Caja, Encabezado, Pagina } from "@/components/app/pagina";
import { Insignia } from "@/components/app/insignias";
import {
  AgregarVariantes,
  EditarProducto,
  EditorPrecios,
  MinimoVariante,
} from "@/components/productos/edicion";
import { numero, precio } from "@/lib/formato";
import { api, exigir, puede } from "@/lib/sesion";
import type { Bodega, Categoria, Producto } from "@/lib/tipos";

export async function generateMetadata({
  params,
}: PageProps<"/productos/[id]">) {
  const p = await api<Producto>(`/products/${(await params).id}`);
  return { title: `${p.reference} ${p.name}` };
}

export default async function DetalleProducto({
  params,
}: PageProps<"/productos/[id]">) {
  const usuario = await exigir(["PRODUCTS", "VIEW"]);
  const { id } = await params;
  const [p, bodegas, categorias] = await Promise.all([
    api<Producto>(`/products/${id}`),
    api<Bodega[]>("/warehouses"),
    api<Categoria[]>("/categories"),
  ]);
  const editar = puede(usuario, "PRODUCTS", "EDIT");
  const editarMinimo = editar || puede(usuario, "INVENTORY", "EDIT");
  const editarPrecios = puede(usuario, "SALES", "EDIT") || editar;
  const verCostos = puede(usuario, "REPORTS") || puede(usuario, "PURCHASES");
  const existencia = p.variants.reduce((s, v) => s + v.onHand, 0);
  const comprometidas = p.variants.reduce((s, v) => s + v.reserved, 0);
  const valor = p.variants.reduce((s, v) => s + v.onHand * (v.avgCost ?? 0), 0);
  const colores = [...new Set(p.variants.map((v) => v.color))];

  return (
    <Pagina ancha>
      <Encabezado
        volver={{ href: "/productos", texto: "Productos" }}
        titulo={
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">{p.reference}</span>{" "}
            {p.name}
            {!p.active && <Insignia tono="neutro">Inactiva</Insignia>}
          </span>
        }
        descripcion={p.description || undefined}
      >
        {editar && <EditarProducto producto={p} categorias={categorias} />}
      </Encabezado>

      <dl className="mb-4 grid grid-cols-2 gap-4 rounded-xl border bg-card p-4 sm:grid-cols-4">
        <Dato etiqueta="Categoría">{p.category.name}</Dato>
        <Dato etiqueta="Existencia">{numero(existencia)} prendas</Dato>
        <Dato etiqueta="Comprometidas">{numero(comprometidas)}</Dato>
        <Dato etiqueta={verCostos ? "Valor al costo promedio" : "Variantes"}>
          {verCostos ? precio(Math.round(valor)) : p.variants.length}
        </Dato>
      </dl>

      <div className="grid gap-4 xl:grid-cols-[1fr_22rem]">
        <Caja
          titulo={`Variantes (${p.variants.length})`}
          accion={editar && <AgregarVariantes productoId={p.id} />}
        >
          {colores.map((color) => (
            <div key={color} className="border-b last:border-0">
              <h3 className="bg-muted/40 px-4 py-2 text-sm font-semibold">
                {color}
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-3 pl-4 font-medium">Talla</th>
                      <th className="px-3 py-2 font-medium">SKU</th>
                      {bodegas.map((b) => (
                        <th
                          key={b.id}
                          className="px-3 py-2 text-right font-medium"
                          title={b.name}
                        >
                          {b.code}
                        </th>
                      ))}
                      <th className="px-3 py-2 text-right font-medium">
                        Comprom.
                      </th>
                      {verCostos && (
                        <th className="px-3 py-2 text-right font-medium">
                          Costo prom.
                        </th>
                      )}
                      <th className="py-2 pr-4 pl-3 text-right font-medium">
                        Mínimo
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.variants
                      .filter((v) => v.color === color)
                      .map((v) => {
                        const bajo = v.onHand - v.reserved < v.minStock;
                        return (
                          <tr
                            key={v.id}
                            className={bajo ? "bg-aviso/5" : undefined}
                          >
                            <td className="py-1.5 pr-3 pl-4 font-semibold">
                              {v.size}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap">
                              {v.sku}
                            </td>
                            {bodegas.map((b) => (
                              <td
                                key={b.id}
                                className="px-3 py-1.5 text-right tabular-nums"
                              >
                                {v.stocks.find((s) => s.warehouseId === b.id)
                                  ?.onHand ?? 0}
                              </td>
                            ))}
                            <td className="px-3 py-1.5 text-right tabular-nums">
                              {v.reserved || "—"}
                            </td>
                            {verCostos && (
                              <td className="px-3 py-1.5 text-right whitespace-nowrap tabular-nums">
                                {precio(v.avgCost)}
                              </td>
                            )}
                            <td className="py-1.5 pr-4 pl-3 text-right">
                              {editarMinimo ? (
                                <MinimoVariante
                                  id={v.id}
                                  minimo={v.minStock}
                                  bajo={bajo}
                                />
                              ) : (
                                v.minStock
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </Caja>

        <Caja titulo="Precios por lista y volumen">
          <p className="px-4 pt-3 text-sm text-muted-foreground">
            El tramo se decide sumando todas las tallas y colores de esta
            referencia en el pedido.
          </p>
          <div className="grid gap-4 p-4">
            {p.prices.map((l) => (
              <EditorPrecios
                key={l.priceListId}
                productoId={p.id}
                lista={l}
                editable={editarPrecios}
              />
            ))}
          </div>
        </Caja>
      </div>
    </Pagina>
  );
}
