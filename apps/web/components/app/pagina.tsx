import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** Marco común de las páginas. */
export function Pagina({
  children,
  ancha = false,
}: {
  children: React.ReactNode;
  ancha?: boolean;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 py-5 sm:px-6 lg:px-8 lg:py-8",
        ancha ? "max-w-7xl" : "max-w-6xl",
      )}
    >
      {children}
    </div>
  );
}

/** Título de cada sección, con acciones a la derecha. */
export function Encabezado({
  titulo,
  descripcion,
  volver,
  children,
}: {
  titulo: React.ReactNode;
  descripcion?: React.ReactNode;
  volver?: { href: string; texto: string };
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      {volver && (
        <Link
          href={volver.href}
          className="mb-2 -ml-1 inline-flex items-center gap-1 rounded text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          {volver.texto}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold sm:text-3xl">{titulo}</h1>
          {descripcion && (
            <p className="mt-1 text-muted-foreground">{descripcion}</p>
          )}
        </div>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    </div>
  );
}

/** Caja blanca con borde para agrupar contenido. */
export function Caja({
  titulo,
  accion,
  children,
  className,
}: {
  titulo?: React.ReactNode;
  accion?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border bg-card", className)}>
      {(titulo || accion) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          {titulo && <h2 className="text-base font-semibold">{titulo}</h2>}
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

/** Cifra destacada del resumen. */
export function Cifra({
  titulo,
  valor,
  detalle,
  tono,
}: {
  titulo: string;
  valor: React.ReactNode;
  detalle?: React.ReactNode;
  tono?: "aviso" | "exito";
}) {
  return (
    <div className="min-w-0 rounded-xl border bg-card p-3 sm:p-4">
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p
        className={cn(
          "mt-1 font-heading text-xl font-semibold tabular-nums sm:text-2xl",
          tono === "aviso" && "text-aviso",
          tono === "exito" && "text-exito",
        )}
      >
        {valor}
      </p>
      {detalle && (
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          {detalle}
        </p>
      )}
    </div>
  );
}

export function Vacio({
  titulo,
  children,
}: {
  titulo: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="font-medium">{titulo}</p>
      {children && (
        <div className="mt-1 text-sm text-muted-foreground">{children}</div>
      )}
    </div>
  );
}

/** Dato con etiqueta, para fichas de detalle. */
export function Dato({
  etiqueta,
  children,
}: {
  etiqueta: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className="mt-0.5 font-medium break-words">{children}</dd>
    </div>
  );
}
