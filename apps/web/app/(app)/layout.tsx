import { Marca } from "@/components/app/marca";
import {
  NavegacionLateral,
  NavegacionMovil,
} from "@/components/app/navegacion";
import { UsuarioMenu } from "@/components/app/usuario-menu";
import { menuPara } from "@/lib/menu";
import { usuarioActual } from "@/lib/sesion";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const usuario = await usuarioActual();
  const grupos = menuPara(usuario);
  return (
    <div className="flex min-h-svh flex-col lg:flex-row">
      {/* Escritorio: barra lateral fija. */}
      <aside className="hidden bg-sidebar text-sidebar-foreground lg:sticky lg:top-0 lg:flex lg:h-svh lg:w-64 lg:shrink-0 lg:flex-col">
        <div className="px-5 py-5">
          <Marca claro />
        </div>
        <nav
          aria-label="Principal"
          className="flex-1 overflow-y-auto px-3 pb-4"
        >
          <NavegacionLateral grupos={grupos} />
        </nav>
        <div className="border-t border-white/10 p-3">
          <UsuarioMenu usuario={usuario} />
        </div>
      </aside>

      {/* Celular y tableta: cabecera con el menú. */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 bg-sidebar px-2 text-sidebar-foreground lg:hidden">
        <NavegacionMovil
          grupos={grupos}
          pie={<UsuarioMenu usuario={usuario} />}
        />
        <Marca claro />
      </header>

      <main id="contenido" className="min-w-0 flex-1">
        {children}
      </main>
    </div>
  );
}
