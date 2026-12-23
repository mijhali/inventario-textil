import { Badge } from "@/components/ui/badge";
import { ESTADOS_COMPRA, ESTADOS_PEDIDO, MOVIMIENTOS } from "@/lib/formato";
import type { EstadoCompra, EstadoPedido, TipoMovimiento } from "@/lib/tipos";
import { cn } from "@/lib/utils";

const base = "rounded-full border-transparent font-medium whitespace-nowrap";
const TONOS = {
  aviso: "bg-aviso/15 text-[oklch(0.45_0.12_60)]",
  exito: "bg-exito/15 text-[oklch(0.4_0.1_155)]",
  neutro: "bg-muted text-muted-foreground",
  primario: "bg-secondary text-secondary-foreground",
  peligro: "bg-destructive/10 text-destructive",
};

export function Insignia({
  tono,
  children,
}: {
  tono: keyof typeof TONOS;
  children: React.ReactNode;
}) {
  return (
    <Badge variant="outline" className={cn(base, TONOS[tono])}>
      {children}
    </Badge>
  );
}

export function EstadoDePedido({ estado }: { estado: EstadoPedido }) {
  return (
    <Insignia
      tono={
        estado === "PENDING"
          ? "aviso"
          : estado === "DISPATCHED"
            ? "exito"
            : "neutro"
      }
    >
      {ESTADOS_PEDIDO[estado]}
    </Insignia>
  );
}

export function EstadoDeCompra({ estado }: { estado: EstadoCompra }) {
  return (
    <Insignia
      tono={
        estado === "ORDERED"
          ? "aviso"
          : estado === "RECEIVED"
            ? "exito"
            : "neutro"
      }
    >
      {ESTADOS_COMPRA[estado]}
    </Insignia>
  );
}

export function TipoDeMovimiento({ tipo }: { tipo: TipoMovimiento }) {
  const tono =
    tipo === "PURCHASE" || tipo === "ENTRY" || tipo === "TRANSFER_IN"
      ? "exito"
      : tipo === "ADJUSTMENT"
        ? "primario"
        : tipo === "SALE"
          ? "primario"
          : "peligro";
  return <Insignia tono={tono}>{MOVIMIENTOS[tipo]}</Insignia>;
}

/** Cantidad con signo y color: +12 verde, −3 rojo. */
export function Cantidad({ n }: { n: number }) {
  return (
    <span
      className={cn(
        "font-medium tabular-nums",
        n > 0 ? "text-exito" : n < 0 ? "text-destructive" : "",
      )}
    >
      {n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0"}
    </span>
  );
}
