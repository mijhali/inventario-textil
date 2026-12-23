import { DialogoUsuario } from "@/components/admin/dialogo-usuario";
import { Insignia } from "@/components/app/insignias";
import { Caja, Encabezado, Pagina } from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { fechaHora } from "@/lib/formato";
import { api, exigir } from "@/lib/sesion";
import type { Rol, UsuarioAdmin } from "@/lib/tipos";

export const metadata = { title: "Usuarios" };

export default async function PaginaUsuarios() {
  const yo = await exigir(["ADMIN", "EDIT"]);
  const [usuarios, { roles }] = await Promise.all([
    api<UsuarioAdmin[]>("/admin/users"),
    api<{ roles: Rol[] }>("/admin/roles"),
  ]);
  const opciones = roles.map((r) => ({ id: r.id, name: r.name }));
  const columnas: Columna<UsuarioAdmin>[] = [
    {
      titulo: "Usuario",
      movil: "titulo",
      celda: (u) => (
        <span>
          {u.name} {!u.active && <Insignia tono="neutro">Desactivado</Insignia>}
          <span className="block text-xs font-normal text-muted-foreground">
            {u.email}
          </span>
        </span>
      ),
    },
    { titulo: "Rol", celda: (u) => u.role.name },
    {
      titulo: "Última actividad",
      celda: (u) => (u.lastActivity ? fechaHora(u.lastActivity) : "—"),
    },
    {
      titulo: "",
      celda: (u) => (
        <DialogoUsuario usuario={u} roles={opciones} esYo={u.id === yo.id} />
      ),
    },
  ];
  return (
    <Pagina>
      <Encabezado
        titulo="Usuarios"
        descripcion="Quién entra al sistema y con qué rol."
      >
        <DialogoUsuario roles={opciones} />
      </Encabezado>
      <Caja>
        <Tabla
          etiqueta="Usuarios"
          columnas={columnas}
          filas={usuarios}
          clave={(u) => u.id}
        />
      </Caja>
    </Pagina>
  );
}
