"use client";

import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { type DatosProveedor, guardarProveedor } from "@/app/acciones";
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
import type { Proveedor } from "@/lib/tipos";

const VACIO: DatosProveedor = {
  name: "",
  ruc: "",
  contact: "",
  phone: "",
  email: "",
  city: "",
};

export function DialogoProveedor({ proveedor }: { proveedor?: Proveedor }) {
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState<DatosProveedor>(
    proveedor
      ? {
          name: proveedor.name,
          ruc: proveedor.ruc,
          contact: proveedor.contact,
          phone: proveedor.phone,
          email: proveedor.email,
          city: proveedor.city,
        }
      : VACIO,
  );
  const [pendiente, iniciar] = useTransition();
  const campo = (k: keyof DatosProveedor) => ({
    value: d[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setD({ ...d, [k]: e.target.value }),
  });
  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        {proveedor ? (
          <Button variant="ghost" size="sm" className="h-9">
            <Pencil aria-hidden="true" /> Editar
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden="true" /> Nuevo proveedor
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {proveedor ? `Editar ${proveedor.name}` : "Nuevo proveedor"}
          </DialogTitle>
        </DialogHeader>
        <form
          id="form-proveedor"
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            iniciar(async () => {
              if (avisar(await guardarProveedor(d, proveedor?.id))) {
                setAbierto(false);
                if (!proveedor) setD(VACIO);
              }
            });
          }}
        >
          <div className="sm:col-span-2">
            <Campo id="prov-nombre" etiqueta="Razón social">
              <Input required {...campo("name")} />
            </Campo>
          </div>
          <Campo id="prov-ruc" etiqueta="RUC">
            <Input
              required
              inputMode="numeric"
              pattern="\d{11}"
              title="11 dígitos"
              {...campo("ruc")}
            />
          </Campo>
          <Campo id="prov-ciudad" etiqueta="Ciudad" opcional>
            <Input {...campo("city")} />
          </Campo>
          <Campo id="prov-contacto" etiqueta="Contacto" opcional>
            <Input {...campo("contact")} />
          </Campo>
          <Campo id="prov-telefono" etiqueta="Teléfono" opcional>
            <Input type="tel" {...campo("phone")} />
          </Campo>
          <div className="sm:col-span-2">
            <Campo id="prov-correo" etiqueta="Correo" opcional>
              <Input type="email" {...campo("email")} />
            </Campo>
          </div>
        </form>
        <DialogFooter>
          <Button type="submit" form="form-proveedor" disabled={pendiente}>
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
