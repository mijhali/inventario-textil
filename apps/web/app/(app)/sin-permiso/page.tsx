import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { usuarioActual } from "@/lib/sesion";

export const metadata = { title: "Sin permiso" };

export default async function SinPermiso() {
  const usuario = await usuarioActual();
  return (
    <div className="mx-auto grid max-w-md justify-items-center px-4 py-20 text-center">
      <ShieldAlert aria-hidden="true" className="size-10 text-hilo" />
      <h1 className="mt-4 text-2xl font-semibold">
        Tu rol no tiene acceso a esta sección
      </h1>
      <p className="mt-2 text-muted-foreground">
        Entraste como <strong>{usuario.role.name}</strong>. Si necesitas verla,
        pide a administración que ajuste los permisos de tu rol.
      </p>
      <Button asChild className="mt-6">
        <Link href="/">Volver al inicio</Link>
      </Button>
    </div>
  );
}
