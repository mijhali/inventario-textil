import Link from "next/link";
import { Caja, Encabezado, Pagina, Vacio } from "@/components/app/pagina";
import { DialogoLista } from "@/components/ventas/dialogo-lista";
import { precio } from "@/lib/formato";
import { api, exigir, puede } from "@/lib/sesion";
import type { ListaPrecios } from "@/lib/tipos";

export const metadata = { title: "Listas de precios" };

export default async function PaginaListas() {
  const usuario = await exigir(["SALES", "VIEW"]);
  const listas = await api<ListaPrecios[]>("/price-lists");
  const editar = puede(usuario, "SALES", "EDIT");
  return (
    <Pagina ancha>
      <Encabezado
        titulo="Listas de precios"
        descripcion="Precio por prenda según la lista del cliente y cuántas lleva de la misma referencia. Los precios se cambian en cada producto."
      >
        {editar && <DialogoLista />}
      </Encabezado>
      <div className="grid gap-4 lg:grid-cols-3">
        {listas.map((l) => {
          const tramos = [
            ...new Set(l.products.flatMap((p) => p.tiers.map((t) => t.minQty))),
          ].sort((a, b) => a - b);
          return (
            <Caja
              key={l.id}
              titulo={l.name}
              accion={editar && <DialogoLista lista={l} />}
            >
              <p className="px-4 pt-3 text-sm text-muted-foreground">
                {l.description} {l._count.customers}{" "}
                {l._count.customers === 1 ? "cliente" : "clientes"}.
              </p>
              {l.products.length === 0 ? (
                <Vacio titulo="Todavía sin precios">
                  Ponlos desde la ficha de cada referencia.
                </Vacio>
              ) : (
                <div className="overflow-x-auto p-2">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-muted-foreground">
                        <th className="px-2 py-2 font-medium">Referencia</th>
                        {tramos.map((t) => (
                          <th
                            key={t}
                            className="px-2 py-2 text-right font-medium whitespace-nowrap"
                          >
                            {t === 1 ? "1+" : `${t}+`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {l.products.map((p) => (
                        <tr key={p.product.id} className="border-t">
                          <td className="px-2 py-1.5">
                            <Link
                              href={`/productos/${p.product.id}`}
                              className="font-medium hover:underline"
                              title={p.product.name}
                            >
                              {p.product.reference}
                            </Link>
                          </td>
                          {tramos.map((t) => {
                            const tramo = p.tiers.find((x) => x.minQty === t);
                            return (
                              <td
                                key={t}
                                className="px-2 py-1.5 text-right tabular-nums"
                              >
                                {tramo ? precio(tramo.price) : "—"}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Caja>
          );
        })}
      </div>
    </Pagina>
  );
}
