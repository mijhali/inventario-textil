import { Search } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Un select nativo con el aspecto de los inputs. */
export const claseSelect =
  "h-11 w-full rounded-md border border-input bg-background px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive md:h-9 md:text-sm";

/**
 * Filtros como formulario GET: funcionan sin JavaScript y la dirección se
 * puede guardar o compartir.
 */
export function Filtros({
  children,
  limpiar,
}: {
  children: React.ReactNode;
  limpiar?: string;
}) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-3 border-b p-4">
      {children}
      <div className="flex gap-2">
        <Button type="submit" variant="secondary" className="md:h-9">
          Filtrar
        </Button>
        {limpiar && (
          <Button asChild variant="ghost" className="md:h-9">
            <Link href={limpiar}>Limpiar</Link>
          </Button>
        )}
      </div>
    </form>
  );
}

export function CampoFiltro({
  etiqueta,
  children,
  className,
}: {
  etiqueta: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "grid min-w-0 gap-1 text-xs font-medium text-muted-foreground",
        className,
      )}
    >
      {etiqueta}
      {children}
    </label>
  );
}

export function Buscar({
  valor,
  placeholder = "Buscar…",
  className,
}: {
  valor?: string;
  placeholder?: string;
  className?: string;
}) {
  return (
    <CampoFiltro etiqueta="Buscar" className={cn("w-full sm:w-64", className)}>
      <span className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          name="buscar"
          defaultValue={valor}
          placeholder={placeholder}
          className="pl-9 md:h-9"
        />
      </span>
    </CampoFiltro>
  );
}

export function Seleccion({
  nombre,
  etiqueta,
  valor,
  opciones,
  todos = "Todos",
  className,
}: {
  nombre: string;
  etiqueta: string;
  valor?: string;
  opciones: { valor: string; texto: string }[];
  todos?: string | null;
  className?: string;
}) {
  return (
    <CampoFiltro
      etiqueta={etiqueta}
      className={cn("w-full sm:w-44", className)}
    >
      <select name={nombre} defaultValue={valor ?? ""} className={claseSelect}>
        {todos !== null && <option value="">{todos}</option>}
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </CampoFiltro>
  );
}

export function Fecha({
  nombre,
  etiqueta,
  valor,
}: {
  nombre: string;
  etiqueta: string;
  valor?: string;
}) {
  return (
    <CampoFiltro etiqueta={etiqueta} className="w-[calc(50%-0.375rem)] sm:w-40">
      <Input
        type="date"
        name={nombre}
        defaultValue={valor}
        className="md:h-9"
      />
    </CampoFiltro>
  );
}

/** Anterior / siguiente conservando los filtros. */
export function Paginacion({
  pagina,
  paginas,
  total,
  base,
  params,
}: {
  pagina: number;
  paginas: number;
  total: number;
  base: string;
  params: Record<string, string | undefined>;
}) {
  if (paginas <= 1)
    return (
      <p className="border-t px-4 py-3 text-sm text-muted-foreground">
        {total.toLocaleString("es-PE")} en total
      </p>
    );
  const ir = (n: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
      if (v && k !== "pagina") q.set(k, v);
    if (n > 1) q.set("pagina", String(n));
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };
  return (
    <nav
      aria-label="Páginas"
      className="flex items-center justify-between gap-2 border-t px-4 py-3 text-sm"
    >
      <span className="text-muted-foreground">
        Página {pagina} de {paginas} · {total.toLocaleString("es-PE")} en total
      </span>
      <span className="flex gap-2">
        {pagina > 1 ? (
          <Button asChild variant="outline" size="sm" className="h-9">
            <Link href={ir(pagina - 1)}>Anterior</Link>
          </Button>
        ) : null}
        {pagina < paginas ? (
          <Button asChild variant="outline" size="sm" className="h-9">
            <Link href={ir(pagina + 1)}>Siguiente</Link>
          </Button>
        ) : null}
      </span>
    </nav>
  );
}
