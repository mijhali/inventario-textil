import Link from "next/link";
import { cn } from "@/lib/utils";

export interface Columna<T> {
  titulo: string;
  celda: (fila: T) => React.ReactNode;
  /** Números a la derecha, con cifras alineadas. */
  numero?: boolean;
  /**
   * En celular cada fila es una tarjeta: "titulo" va arriba en negrita,
   * "oculta" no se muestra y las demás van como «etiqueta: valor».
   */
  movil?: "titulo" | "oculta";
  className?: string;
}

/**
 * Tabla en computador y tableta; lista de tarjetas en celular. Si `enlace`
 * devuelve una dirección, cada fila lleva a ella.
 */
export function Tabla<T>({
  columnas,
  filas,
  clave,
  enlace,
  pie,
  resaltar,
  etiqueta,
}: {
  columnas: Columna<T>[];
  filas: T[];
  clave: (fila: T) => string;
  enlace?: (fila: T) => string;
  pie?: React.ReactNode[];
  resaltar?: (fila: T) => boolean;
  etiqueta: string;
}) {
  const titulo = columnas.find((c) => c.movil === "titulo") ?? columnas[0];
  const resto = columnas.filter((c) => c !== titulo && c.movil !== "oculta");
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm" aria-label={etiqueta}>
          <thead>
            <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
              {columnas.map((c) => (
                <th
                  key={c.titulo}
                  scope="col"
                  className={cn(
                    "px-3 py-2.5 font-medium whitespace-nowrap first:pl-4 last:pr-4",
                    c.numero && "text-right",
                    c.className,
                  )}
                >
                  {c.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((fila) => (
              <tr
                key={clave(fila)}
                className={cn(
                  "group border-b last:border-0 hover:bg-muted/40",
                  resaltar?.(fila) && "bg-aviso/5",
                )}
              >
                {columnas.map((c, i) => (
                  <td
                    key={c.titulo}
                    className={cn(
                      "px-3 py-2.5 align-top first:pl-4 last:pr-4",
                      c.numero && "text-right whitespace-nowrap tabular-nums",
                      c.className,
                    )}
                  >
                    {enlace && i === 0 ? (
                      <Link
                        href={enlace(fila)}
                        className="font-medium text-primary underline-offset-4 group-hover:underline"
                      >
                        {c.celda(fila)}
                      </Link>
                    ) : (
                      c.celda(fila)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {pie && (
            <tfoot>
              <tr className="border-t-2 bg-muted/30 font-semibold">
                {pie.map((p, i) => (
                  <td
                    key={i}
                    className={cn(
                      "px-3 py-2.5 first:pl-4 last:pr-4",
                      columnas[i]?.numero &&
                        "text-right whitespace-nowrap tabular-nums",
                    )}
                  >
                    {p}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <ul className="divide-y md:hidden" aria-label={etiqueta}>
        {filas.map((fila) => {
          const contenido = (
            <>
              <div className="font-semibold">{titulo.celda(fila)}</div>
              <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                {resto.map((c) => (
                  <div key={c.titulo} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">
                      {c.titulo}
                    </dt>
                    <dd
                      className={cn("break-words", c.numero && "tabular-nums")}
                    >
                      {c.celda(fila)}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          );
          return (
            <li
              key={clave(fila)}
              className={cn(resaltar?.(fila) && "bg-aviso/5")}
            >
              {enlace ? (
                <Link
                  href={enlace(fila)}
                  className="block px-4 py-3 active:bg-muted"
                >
                  {contenido}
                </Link>
              ) : (
                <div className="px-4 py-3">{contenido}</div>
              )}
            </li>
          );
        })}
        {pie && (
          <li className="bg-muted/30 px-4 py-3 text-sm font-semibold">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
              {pie.map((p, i) =>
                i > 0 && p !== null && p !== undefined && p !== "" ? (
                  <div key={i}>
                    <dt className="text-xs font-normal text-muted-foreground">
                      {columnas[i]?.titulo}
                    </dt>
                    <dd className="tabular-nums">{p}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          </li>
        )}
      </ul>
    </>
  );
}
