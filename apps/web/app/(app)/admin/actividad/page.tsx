import {
  Fecha,
  Filtros,
  Paginacion,
  Seleccion,
} from "@/components/app/filtros";
import { Insignia } from "@/components/app/insignias";
import { Caja, Encabezado, Pagina, Vacio } from "@/components/app/pagina";
import { type Columna, Tabla } from "@/components/app/tabla";
import { fechaHora, MODULOS } from "@/lib/formato";
import { api, consulta, exigir, puede } from "@/lib/sesion";
import type {
  Actividad,
  Modulo,
  Pagina as PaginaDe,
  UsuarioAdmin,
} from "@/lib/tipos";

export const metadata = { title: "Actividad" };

export default async function PaginaActividad({
  searchParams,
}: PageProps<"/admin/actividad">) {
  const yo = await exigir(["ADMIN", "VIEW"]);
  const sp = (await searchParams) as Record<string, string | undefined>;
  const params = {
    usuario: sp.usuario,
    modulo: sp.modulo,
    desde: sp.desde,
    hasta: sp.hasta,
    pagina: sp.pagina,
  };
  const [d, usuarios] = await Promise.all([
    api<PaginaDe<Actividad>>(
      `/admin/activity${consulta({ ...params, porPagina: 40 })}`,
    ),
    puede(yo, "ADMIN", "EDIT")
      ? api<UsuarioAdmin[]>("/admin/users")
      : Promise.resolve([]),
  ]);
  const columnas: Columna<Actividad>[] = [
    {
      titulo: "Fecha",
      celda: (a) => (
        <span className="whitespace-nowrap">{fechaHora(a.createdAt)}</span>
      ),
    },
    {
      titulo: "Usuario",
      celda: (a) =>
        a.user ? (
          <span>
            {a.user.name}
            <span className="block text-xs text-muted-foreground">
              {a.user.role.name}
            </span>
          </span>
        ) : (
          "—"
        ),
    },
    {
      titulo: "Módulo",
      celda: (a) => <Insignia tono="primario">{MODULOS[a.module]}</Insignia>,
    },
    { titulo: "Qué hizo", movil: "titulo", celda: (a) => a.summary },
  ];
  return (
    <Pagina ancha>
      <Encabezado
        titulo="Registro de actividad"
        descripcion="Cada cambio queda registrado con quién lo hizo y cuándo, en la misma transacción que el cambio."
      />
      <Caja>
        <Filtros limpiar="/admin/actividad">
          {usuarios.length > 0 && (
            <Seleccion
              nombre="usuario"
              etiqueta="Usuario"
              valor={sp.usuario}
              opciones={usuarios.map((u) => ({ valor: u.id, texto: u.name }))}
            />
          )}
          <Seleccion
            nombre="modulo"
            etiqueta="Módulo"
            valor={sp.modulo}
            opciones={(Object.keys(MODULOS) as Modulo[]).map((m) => ({
              valor: m,
              texto: MODULOS[m],
            }))}
          />
          <Fecha nombre="desde" etiqueta="Desde" valor={sp.desde} />
          <Fecha nombre="hasta" etiqueta="Hasta" valor={sp.hasta} />
        </Filtros>
        {d.items.length === 0 ? (
          <Vacio titulo="No hay actividad con esos filtros." />
        ) : (
          <Tabla
            etiqueta="Actividad"
            columnas={columnas}
            filas={d.items}
            clave={(a) => a.id}
          />
        )}
        <Paginacion
          pagina={d.pagina}
          paginas={d.paginas}
          total={d.total}
          base="/admin/actividad"
          params={params}
        />
      </Caja>
    </Pagina>
  );
}
