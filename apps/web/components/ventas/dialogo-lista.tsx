"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { guardarLista } from "@/app/acciones";
import { avisar } from "@/components/app/avisar";
import { Campo } from "@/components/app/campo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function DialogoLista({
  lista,
}: {
  lista?: { id: string; name: string; description: string };
}) {
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState({
    name: lista?.name ?? "",
    description: lista?.description ?? "",
  });
  const [pendiente, iniciar] = useTransition();
  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        {lista ? (
          <Button variant="ghost" size="sm" className="h-9">
            <Pencil aria-hidden="true" /> Editar
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden="true" /> Nueva lista
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {lista ? `Editar «${lista.name}»` : "Nueva lista de precios"}
          </DialogTitle>
        </DialogHeader>
        <form
          id="form-lista"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            iniciar(async () => {
              if (avisar(await guardarLista(d, lista?.id))) setAbierto(false);
            });
          }}
        >
          <Campo id="lista-nombre" etiqueta="Nombre">
            <Input
              required
              value={d.name}
              onChange={(e) => setD({ ...d, name: e.target.value })}
            />
          </Campo>
          <Campo id="lista-desc" etiqueta="Para quién es" opcional>
            <Input
              value={d.description}
              onChange={(e) => setD({ ...d, description: e.target.value })}
            />
          </Campo>
        </form>
        <DialogFooter>
          <Button type="submit" form="form-lista" disabled={pendiente}>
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
