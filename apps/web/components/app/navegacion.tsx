"use client";

import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  ClipboardList,
  History,
  LayoutDashboard,
  Menu,
  Shirt,
  ShieldCheck,
  Tags,
  Truck,
  UserRound,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { Grupo, Icono } from "@/lib/menu";
import { cn } from "@/lib/utils";

const ICONOS: Record<Icono, typeof Menu> = {
  inicio: LayoutDashboard,
  productos: Shirt,
  existencias: Boxes,
  movimientos: ArrowLeftRight,
  compras: Truck,
  proveedores: ClipboardList,
  pedidos: ClipboardList,
  clientes: Users,
  listas: Tags,
  reportes: BarChart3,
  usuarios: UserRound,
  roles: ShieldCheck,
  actividad: History,
};

/** Las rutas con subrutas propias en el menú solo se marcan exactas. */
const EXACTAS = new Set(["/", "/inventario", "/compras", "/ventas"]);

function Enlaces({
  grupos,
  alNavegar,
}: {
  grupos: Grupo[];
  alNavegar?: () => void;
}) {
  const ruta = usePathname();
  const todas = grupos.flatMap((g) => g.enlaces.map((e) => e.href));
  const activo = (href: string) => {
    if (ruta === href) return true;
    if (!ruta.startsWith(`${href}/`)) return false;
    // /ventas/123 marca Pedidos, pero /ventas/clientes marca Clientes.
    if (!EXACTAS.has(href)) return true;
    return !todas.some(
      (otra) => otra !== href && (ruta === otra || ruta.startsWith(`${otra}/`)),
    );
  };
  return (
    <div className="grid gap-5">
      {grupos.map((g, i) => (
        <div key={g.titulo ?? i}>
          {g.titulo && (
            <p className="mb-1 px-3 text-[11px] font-semibold tracking-wider text-sidebar-foreground/50 uppercase">
              {g.titulo}
            </p>
          )}
          <ul className="grid gap-0.5">
            {g.enlaces.map(({ href, texto, icono }) => {
              const Icono = ICONOS[icono];
              const marcado = activo(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={alNavegar}
                    aria-current={marcado ? "page" : undefined}
                    className={cn(
                      "flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-white/10 hover:text-white",
                      marcado && "bg-white/15 text-white",
                    )}
                  >
                    <Icono
                      aria-hidden="true"
                      className={cn("size-4", marcado && "text-hilo")}
                    />
                    {texto}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function NavegacionLateral({ grupos }: { grupos: Grupo[] }) {
  return <Enlaces grupos={grupos} />;
}

/** En celular y tableta: el menú se abre desde un botón. */
export function NavegacionMovil({
  grupos,
  pie,
}: {
  grupos: Grupo[];
  pie: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Sheet open={abierto} onOpenChange={setAbierto}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 text-white hover:bg-white/10 hover:text-white"
          aria-label="Abrir el menú"
        >
          <Menu aria-hidden="true" className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="flex w-72 flex-col gap-0 border-none bg-sidebar p-0 text-sidebar-foreground"
      >
        <SheetHeader className="px-5 py-4">
          <SheetTitle className="text-white">Menú</SheetTitle>
        </SheetHeader>
        <nav
          aria-label="Principal"
          className="flex-1 overflow-y-auto px-3 pb-4"
        >
          <Enlaces grupos={grupos} alNavegar={() => setAbierto(false)} />
        </nav>
        <div className="border-t border-white/10 p-3">{pie}</div>
      </SheetContent>
    </Sheet>
  );
}
