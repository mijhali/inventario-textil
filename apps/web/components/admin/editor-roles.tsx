"use client";

import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { borrarRol, guardarRol } from "@/app/acciones";
import { avisar } from "@/components/app/avisar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NIVELES } from "@/lib/formato";
import type { Modulo, Nivel, Rol } from "@/lib/tipos";
import { cn } from "@/lib/utils";

const NIVEL_ORDEN: Nivel[] = ["NONE", "VIEW", "EDIT"];

/** Matriz de permisos de un rol: un nivel por módulo. */
function TarjetaRol({
  rol,
  modulos,
  nuevo = false,
  alCrear,
}: {
  rol: Rol;
  modulos: { id: Modulo; name: string }[];
  nuevo?: boolean;
  alCrear?: () => void;
}) {
  const [d, setD] = useState({
    name: rol.name,
    description: rol.description,
    permissions: rol.permissions,
  });
  const [pendiente, iniciar] = useTransition();
  const cambiado =
    nuevo ||
    JSON.stringify(d) !==
      JSON.stringify({
        name: rol.name,
        description: rol.description,
        permissions: rol.permissions,
      });

  return (
    <section className="rounded-xl border bg-card">
      <div className="grid gap-2 border-b p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Nombre del rol"
            value={d.name}
            onChange={(e) => setD({ ...d, name: e.target.value })}
            className="h-9 max-w-56 font-semibold"
          />
          {!nuevo && (
            <span className="text-sm text-muted-foreground">
              {rol.users} {rol.users === 1 ? "usuario" : "usuarios"}
              {rol.system && " · rol de sistema"}
            </span>
          )}
        </div>
        <Input
          aria-label="Descripción del rol"
          value={d.description}
          onChange={(e) => setD({ ...d, description: e.target.value })}
          placeholder="Qué hace este rol"
          className="h-9 text-sm"
        />
      </div>
      <ul className="divide-y">
        {modulos.map((m) => {
          const bloqueado = rol.system && m.id === "ADMIN";
          return (
            <li
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"
            >
              <span className="text-sm font-medium">{m.name}</span>
              <span
                role="radiogroup"
                aria-label={`Acceso a ${m.name}`}
                className="flex rounded-lg border p-0.5"
              >
                {NIVEL_ORDEN.map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={d.permissions[m.id] === n}
                    disabled={bloqueado || (m.id === "REPORTS" && n === "EDIT")}
                    onClick={() =>
                      setD({
                        ...d,
                        permissions: { ...d.permissions, [m.id]: n },
                      })
                    }
                    className={cn(
                      "min-h-8 rounded-md px-2.5 text-xs font-medium text-muted-foreground disabled:opacity-40",
                      d.permissions[m.id] === n &&
                        (n === "NONE"
                          ? "bg-muted text-foreground"
                          : n === "VIEW"
                            ? "bg-secondary text-secondary-foreground"
                            : "bg-primary text-primary-foreground"),
                    )}
                  >
                    {NIVELES[n]}
                  </button>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex justify-between gap-2 border-t p-3">
        {!nuevo && !rol.system ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-9 text-destructive"
            disabled={pendiente}
            onClick={() => {
              if (window.confirm(`¿Borrar el rol ${rol.name}?`))
                iniciar(async () => void avisar(await borrarRol(rol.id)));
            }}
          >
            <Trash2 aria-hidden="true" /> Borrar
          </Button>
        ) : (
          <span />
        )}
        <Button
          size="sm"
          className="h-9"
          disabled={!cambiado || pendiente}
          onClick={() =>
            iniciar(async () => {
              if (
                avisar(await guardarRol(d, nuevo ? undefined : rol.id)) &&
                nuevo
              )
                alCrear?.();
            })
          }
        >
          {pendiente && (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          )}
          {nuevo ? "Crear rol" : "Guardar cambios"}
        </Button>
      </div>
    </section>
  );
}

export function EditorRoles({
  roles,
  modulos,
}: {
  roles: Rol[];
  modulos: { id: Modulo; name: string }[];
}) {
  const [creando, setCreando] = useState(false);
  const vacio: Rol = {
    id: "nuevo",
    name: "",
    description: "",
    system: false,
    users: 0,
    permissions: Object.fromEntries(
      modulos.map((m) => [m.id, "NONE"]),
    ) as Record<Modulo, Nivel>,
  };
  return (
    <div className="grid gap-4">
      <div className="flex justify-end">
        {!creando && (
          <Button onClick={() => setCreando(true)}>
            <Plus aria-hidden="true" /> Nuevo rol
          </Button>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {creando && (
          <TarjetaRol
            rol={vacio}
            modulos={modulos}
            nuevo
            alCrear={() => setCreando(false)}
          />
        )}
        {roles.map((r) => (
          <TarjetaRol
            key={`${r.id}-${JSON.stringify(r.permissions)}-${r.name}`}
            rol={r}
            modulos={modulos}
          />
        ))}
      </div>
    </div>
  );
}
