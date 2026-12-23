"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { type DatosCliente, guardarCliente } from "@/app/acciones";
import { avisar } from "@/components/app/avisar";
import { Campo } from "@/components/app/campo";
import { claseSelect } from "@/components/app/filtros";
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
import type { Cliente } from "@/lib/tipos";

export function DialogoCliente({
  cliente,
  listas,
}: {
  cliente?: Cliente;
  listas: { id: string; name: string }[];
}) {
  const vacio: DatosCliente = {
    name: "",
    document: "",
    contact: "",
    phone: "",
    email: "",
    city: "",
    priceListId: listas[0]?.id ?? "",
    discount: 0,
  };
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState<DatosCliente>(
    cliente
      ? {
          name: cliente.name,
          document: cliente.document,
          contact: cliente.contact,
          phone: cliente.phone,
          email: cliente.email,
          city: cliente.city,
          priceListId: cliente.priceListId,
          discount: cliente.discount,
        }
      : vacio,
  );
  const [pendiente, iniciar] = useTransition();
  const campo = (k: Exclude<keyof DatosCliente, "discount">) => ({
    value: d[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setD({ ...d, [k]: e.target.value }),
  });
  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        {cliente ? (
          <Button variant="ghost" size="sm" className="h-9">
            <Pencil aria-hidden="true" /> Editar
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden="true" /> Nuevo cliente
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {cliente ? `Editar ${cliente.name}` : "Nuevo cliente"}
          </DialogTitle>
        </DialogHeader>
        <form
          id="form-cliente"
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            iniciar(async () => {
              if (avisar(await guardarCliente(d, cliente?.id))) {
                setAbierto(false);
                if (!cliente) setD(vacio);
              }
            });
          }}
        >
          <div className="sm:col-span-2">
            <Campo id="cli-nombre" etiqueta="Nombre o razón social">
              <Input required {...campo("name")} />
            </Campo>
          </div>
          <Campo id="cli-doc" etiqueta="DNI o RUC">
            <Input
              required
              inputMode="numeric"
              pattern="\d{8}|\d{11}"
              title="8 u 11 dígitos"
              {...campo("document")}
            />
          </Campo>
          <Campo id="cli-ciudad" etiqueta="Ciudad" opcional>
            <Input {...campo("city")} />
          </Campo>
          <Campo id="cli-lista" etiqueta="Lista de precios">
            <select
              value={d.priceListId}
              onChange={(e) => setD({ ...d, priceListId: e.target.value })}
              className={claseSelect}
            >
              {listas.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="cli-desc" etiqueta="Descuento habitual %">
            <Input
              type="number"
              min={0}
              max={30}
              value={d.discount}
              onChange={(e) => setD({ ...d, discount: Number(e.target.value) })}
            />
          </Campo>
          <Campo id="cli-contacto" etiqueta="Contacto" opcional>
            <Input {...campo("contact")} />
          </Campo>
          <Campo id="cli-tel" etiqueta="Teléfono" opcional>
            <Input type="tel" {...campo("phone")} />
          </Campo>
          <div className="sm:col-span-2">
            <Campo id="cli-correo" etiqueta="Correo" opcional>
              <Input type="email" {...campo("email")} />
            </Campo>
          </div>
        </form>
        <DialogFooter>
          <Button type="submit" form="form-cliente" disabled={pendiente}>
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
