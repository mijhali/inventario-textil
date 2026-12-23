"use client";

import { LoaderCircle } from "lucide-react";
import { useTransition } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Resultado } from "@/lib/tipos";
import { avisar } from "./avisar";

/**
 * Botón que corre una acción del servidor después de confirmarla.
 * La acción ya viene con sus datos: `accion={despacharPedido.bind(null, id)}`.
 */
export function BotonAccion({
  accion,
  texto,
  confirmar,
  detalle,
  variante = "default",
  icono,
}: {
  accion: () => Promise<Resultado<unknown> | undefined>;
  texto: string;
  confirmar: string;
  detalle: React.ReactNode;
  variante?: "default" | "outline" | "destructive";
  icono?: React.ReactNode;
}) {
  const [pendiente, iniciar] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant={variante} disabled={pendiente}>
          {pendiente ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            icono
          )}
          {texto}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{confirmar}</AlertDialogTitle>
          <AlertDialogDescription>{detalle}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Volver</AlertDialogCancel>
          <AlertDialogAction
            variant={variante === "destructive" ? "destructive" : "default"}
            onClick={() => iniciar(async () => void avisar(await accion()))}
          >
            {texto}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
