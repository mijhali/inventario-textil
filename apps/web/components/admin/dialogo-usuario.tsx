"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { crearUsuario, guardarUsuario } from "@/app/acciones";
import { avisar } from "@/components/app/avisar";
import { Campo } from "@/components/app/campo";
import { claseSelect } from "@/components/app/filtros";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { UsuarioAdmin } from "@/lib/tipos";

export function DialogoUsuario({
  usuario,
  roles,
  esYo = false,
}: {
  usuario?: UsuarioAdmin;
  roles: { id: string; name: string }[];
  esYo?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState({
    name: usuario?.name ?? "",
    email: usuario?.email ?? "",
    roleId: usuario?.role.id ?? roles[0]?.id ?? "",
    password: "",
    active: usuario?.active ?? true,
  });
  const [pendiente, iniciar] = useTransition();
  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        {usuario ? (
          <Button variant="ghost" size="sm" className="h-9">
            <Pencil aria-hidden="true" /> Editar
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden="true" /> Nuevo usuario
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {usuario ? `Editar a ${usuario.name}` : "Nuevo usuario"}
          </DialogTitle>
          <DialogDescription>
            Lo que puede ver y hacer depende de su rol.
          </DialogDescription>
        </DialogHeader>
        <form
          id="form-usuario"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            iniciar(async () => {
              const r = usuario
                ? await guardarUsuario(usuario.id, {
                    name: d.name,
                    roleId: d.roleId,
                    active: d.active,
                    password: d.password || undefined,
                  })
                : await crearUsuario({
                    name: d.name,
                    email: d.email,
                    roleId: d.roleId,
                    password: d.password,
                  });
              if (avisar(r)) setAbierto(false);
            });
          }}
        >
          <Campo id="u-nombre" etiqueta="Nombre">
            <Input
              required
              value={d.name}
              onChange={(e) => setD({ ...d, name: e.target.value })}
            />
          </Campo>
          <Campo
            id="u-correo"
            etiqueta="Correo"
            ayuda={usuario ? "El correo no se cambia." : undefined}
          >
            <Input
              type="email"
              required
              disabled={Boolean(usuario)}
              value={d.email}
              onChange={(e) => setD({ ...d, email: e.target.value })}
            />
          </Campo>
          <Campo
            id="u-rol"
            etiqueta="Rol"
            ayuda={esYo ? "No puedes cambiar tu propio rol." : undefined}
          >
            <select
              value={d.roleId}
              disabled={esYo}
              onChange={(e) => setD({ ...d, roleId: e.target.value })}
              className={claseSelect}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Campo>
          <Campo
            id="u-clave"
            etiqueta={usuario ? "Nueva contraseña" : "Contraseña"}
            opcional={Boolean(usuario)}
            ayuda="Mínimo 8 caracteres."
          >
            <Input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required={!usuario}
              value={d.password}
              onChange={(e) => setD({ ...d, password: e.target.value })}
            />
          </Campo>
          {usuario && !esYo && (
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <span>
                <span className="block font-medium">Activo</span>
                <span className="text-muted-foreground">
                  Un usuario desactivado ya no puede entrar; su historial se
                  conserva.
                </span>
              </span>
              <Switch
                checked={d.active}
                onCheckedChange={(active) => setD({ ...d, active })}
              />
            </label>
          )}
        </form>
        <DialogFooter>
          <Button type="submit" form="form-usuario" disabled={pendiente}>
            {pendiente && (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            )}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
