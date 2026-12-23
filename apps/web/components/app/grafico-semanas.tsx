import { diaCorto, precioCorto } from "@/lib/formato";

/**
 * Ventas despachadas por semana: una serie, barras de un solo tono. Al pasar
 * el cursor (o enfocar con el teclado) cada barra muestra su cifra; la tabla
 * oculta da los mismos datos a los lectores de pantalla.
 */
export function GraficoSemanas({
  semanas,
}: {
  semanas: { start: string; total: number }[];
}) {
  const max = Math.max(...semanas.map((s) => s.total), 1);
  const tope = Math.ceil(max / 100 / 10_000) * 10_000 * 100; // múltiplo de S/ 10 mil
  return (
    <figure className="px-4 pt-4 pb-3">
      <div className="relative h-48">
        {/* Líneas guía discretas: la mitad y el tope. */}
        {[1, 0.5].map((f) => (
          <div
            key={f}
            className="absolute inset-x-0 border-t border-dashed border-border"
            style={{ bottom: `${f * 100}%` }}
          >
            <span className="absolute -top-2.5 left-0 bg-card pr-1 text-[11px] text-muted-foreground tabular-nums">
              {precioCorto(tope * f)}
            </span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-[2px] pl-16">
          {semanas.map((s) => (
            <div
              key={s.start}
              tabIndex={0}
              className="group relative flex h-full flex-1 items-end justify-center outline-none"
            >
              <div
                className="w-full max-w-10 rounded-t-[4px] bg-[var(--grafico)] transition-opacity group-hover:opacity-80 group-focus-visible:ring-2 group-focus-visible:ring-ring"
                style={{
                  height: `${(s.total / tope) * 100}%`,
                  minHeight: s.total ? 2 : 0,
                }}
              />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-sm group-hover:block group-focus-visible:block">
                Semana del {diaCorto(s.start)}:{" "}
                <strong className="tabular-nums">{precioCorto(s.total)}</strong>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1 flex gap-[2px] pl-16" aria-hidden="true">
        {semanas.map((s, i) => (
          <span
            key={s.start}
            className="flex-1 text-center text-[11px] text-muted-foreground"
          >
            {i % 2 === 0 || semanas.length <= 6 ? diaCorto(s.start) : ""}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Ventas despachadas por semana</caption>
        <thead>
          <tr>
            <th scope="col">Semana que empieza</th>
            <th scope="col">Ventas</th>
          </tr>
        </thead>
        <tbody>
          {semanas.map((s) => (
            <tr key={s.start}>
              <td>{diaCorto(s.start)}</td>
              <td>{precioCorto(s.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
