// Formatos en español de Perú, iguales en el servidor y el navegador.
import type {
  EstadoCompra,
  EstadoPedido,
  Modulo,
  Nivel,
  TipoMovimiento,
} from "./tipos";

const soles = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});
const solesCortos = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  maximumFractionDigits: 0,
});
const entero = new Intl.NumberFormat("es-PE");

/** 4655000 → "S/ 46,550.00". Sin dato (un costo que el rol no ve) → "—". */
export const precio = (centimos: number | null) =>
  centimos === null ? "—" : soles.format(centimos / 100);

/** 4655000 → "S/ 46,550" (sin céntimos, para cifras grandes). */
export const precioCorto = (centimos: number | null) =>
  centimos === null ? "—" : solesCortos.format(centimos / 100);

/** 13224 → "13,224" */
export const numero = (n: number) => entero.format(n);

/** 28.0161 → "28.0 %" */
export const porcentaje = (n: number) =>
  `${n.toLocaleString("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;

/** "1 prenda", "3 prendas" */
export const plural = (n: number, uno: string, varios: string) =>
  `${numero(n)} ${n === 1 ? uno : varios}`;

export const codigoCompra = (n: number) => `C-${String(n).padStart(4, "0")}`;
export const codigoPedido = (n: number) => `P-${String(n).padStart(4, "0")}`;

/** Soles escritos por la persona ("45.5") → céntimos (4550). null si no es válido. */
export function aCentimos(texto: string) {
  const n = Number(texto.replace(",", ".").trim());
  return texto.trim() !== "" && Number.isFinite(n) && n >= 0
    ? Math.round(n * 100)
    : null;
}

/** Céntimos → texto editable ("45.50"). */
export const aSoles = (centimos: number) => (centimos / 100).toFixed(2);

// ---------- Fechas (hora de Lima) ----------

const ZONA = "America/Lima";
const fechaHoraF = new Intl.DateTimeFormat("es-PE", {
  timeZone: ZONA,
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
const fechaF = new Intl.DateTimeFormat("es-PE", {
  timeZone: ZONA,
  day: "numeric",
  month: "short",
  year: "numeric",
});
const diaMesF = new Intl.DateTimeFormat("es-PE", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

/** "11 dic., 3:45 p. m." */
export const fechaHora = (iso: string) => fechaHoraF.format(new Date(iso));
/** "11 dic. 2026" */
export const fecha = (iso: string) => fechaF.format(new Date(iso));
/** "2026-12-11" → "11 dic" */
export const diaCorto = (dia: string) =>
  diaMesF.format(new Date(`${dia}T12:00:00Z`)).replace(".", "");

// ---------- Nombres ----------

export const MODULOS: Record<Modulo, string> = {
  PRODUCTS: "Productos",
  INVENTORY: "Inventario",
  PURCHASES: "Compras",
  SALES: "Ventas",
  REPORTS: "Reportes",
  ADMIN: "Administración",
};

export const NIVELES: Record<Nivel, string> = {
  NONE: "Sin acceso",
  VIEW: "Ver",
  EDIT: "Editar",
};

export const MOVIMIENTOS: Record<TipoMovimiento, string> = {
  PURCHASE: "Compra",
  SALE: "Venta",
  ENTRY: "Entrada",
  EXIT: "Salida",
  ADJUSTMENT: "Ajuste",
  TRANSFER_OUT: "Traslado (sale)",
  TRANSFER_IN: "Traslado (entra)",
};

export const ESTADOS_PEDIDO: Record<EstadoPedido, string> = {
  PENDING: "Pendiente",
  DISPATCHED: "Despachado",
  CANCELLED: "Anulado",
};
export const ESTADOS_COMPRA: Record<EstadoCompra, string> = {
  ORDERED: "Por recibir",
  RECEIVED: "Recibida",
  CANCELLED: "Anulada",
};
