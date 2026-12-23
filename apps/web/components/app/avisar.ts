import { toast } from "sonner";
import type { Resultado } from "@/lib/tipos";

/** Muestra el resultado de una acción como aviso. */
export function avisar<T>(resultado: Resultado<T> | undefined) {
  if (!resultado) return false;
  if (resultado.ok) {
    if (resultado.mensaje) toast.success(resultado.mensaje);
    return true;
  }
  toast.error(resultado.error);
  return false;
}
