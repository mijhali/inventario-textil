import { LogOut } from "lucide-react";
import { cerrarSesion } from "@/app/acciones";
import { Button } from "@/components/ui/button";
import type { Usuario } from "@/lib/tipos";

/** Nombre, rol y salir. Al salir se recarga la página completa. */
export function UsuarioMenu({ usuario }: { usuario: Usuario }) {
  const iniciales = usuario.name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("");
  return (
    <div className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-full bg-hilo text-sm font-semibold text-hilo-foreground"
      >
        {iniciales}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-white">
          {usuario.name}
        </p>
        <p className="truncate text-xs text-sidebar-foreground/70">
          {usuario.role.name}
        </p>
      </div>
      <form action={cerrarSesion}>
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          className="size-10 text-sidebar-foreground hover:bg-white/10 hover:text-white"
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
        >
          <LogOut aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
}
