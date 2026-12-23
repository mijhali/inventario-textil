import { EditorRoles } from "@/components/admin/editor-roles";
import { Encabezado, Pagina } from "@/components/app/pagina";
import { api, exigir } from "@/lib/sesion";
import type { Modulo, Rol } from "@/lib/tipos";

export const metadata = { title: "Roles y permisos" };

export default async function PaginaRoles() {
  await exigir(["ADMIN", "EDIT"]);
  const d = await api<{
    modules: { id: Modulo; name: string }[];
    roles: Rol[];
  }>("/admin/roles");
  return (
    <Pagina ancha>
      <Encabezado
        titulo="Roles y permisos"
        descripcion="Cada rol tiene un nivel por módulo: sin acceso, ver o editar. La API revisa el permiso en cada acción, no solo el menú."
      />
      <EditorRoles roles={d.roles} modulos={d.modules} />
    </Pagina>
  );
}
