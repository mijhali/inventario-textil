// Lo que devuelve la API. Los montos van en céntimos de sol.

export type Modulo =
  "PRODUCTS" | "INVENTORY" | "PURCHASES" | "SALES" | "REPORTS" | "ADMIN";
export type Nivel = "NONE" | "VIEW" | "EDIT";

export interface Usuario {
  id: string;
  name: string;
  email: string;
  role: { id: string; name: string };
  permissions: Record<Modulo, Nivel>;
}

export type Resultado<T = unknown> =
  { ok: true; datos: T; mensaje?: string } | { ok: false; error: string };

export interface Pagina<T> {
  items: T[];
  total: number;
  pagina: number;
  paginas: number;
}

export interface Bodega {
  id: string;
  code: string;
  name: string;
  address: string;
}

export interface Categoria {
  id: string;
  name: string;
  _count: { products: number };
}

// ---------- Productos ----------

export interface ProductoEnLista {
  id: string;
  reference: string;
  name: string;
  active: boolean;
  category: { id: string; name: string };
  variantCount: number;
  colors: string[];
  sizes: string[];
  onHand: number;
  available: number;
  avgCost: number | null; // null si el rol no ve costos
  basePrices: { priceListId: string; name: string; price: number }[];
}

export interface Tramo {
  minQty: number;
  price: number;
}

export interface VarianteDetalle {
  id: string;
  sku: string;
  size: string;
  color: string;
  minStock: number;
  avgCost: number | null; // null si el rol no ve costos
  active: boolean;
  onHand: number;
  reserved: number;
  stocks: {
    warehouseId: string;
    onHand: number;
    reserved: number;
    warehouse: { code: string };
  }[];
}

export interface Producto {
  id: string;
  reference: string;
  name: string;
  description: string;
  active: boolean;
  category: { id: string; name: string };
  variants: VarianteDetalle[];
  prices: { priceListId: string; name: string; tiers: Tramo[] }[];
}

export interface PrendaBuscada {
  id: string;
  sku: string;
  size: string;
  color: string;
  product: { id: string; reference: string; name: string };
  avgCost: number | null; // null si el rol no ve costos
  onHand: number;
  available: number;
}

// ---------- Inventario ----------

export interface FilaStock {
  variantId: string;
  sku: string;
  size: string;
  color: string;
  product: { id: string; reference: string; name: string; category: string };
  minStock: number;
  avgCost: number | null; // null si el rol no ve costos
  warehouses: {
    warehouseId: string;
    onHand: number;
    reserved: number;
    available: number;
  }[];
  onHand: number;
  reserved: number;
  available: number;
  lowStock: boolean;
}

export interface Existencias extends Pagina<FilaStock> {
  warehouses: Bodega[];
  totals: {
    onHand: number;
    reserved: number;
    available: number;
    value: number | null;
  };
  lowStockCount: number;
}

export type TipoMovimiento =
  | "PURCHASE"
  | "SALE"
  | "ENTRY"
  | "EXIT"
  | "ADJUSTMENT"
  | "TRANSFER_OUT"
  | "TRANSFER_IN";

export interface Movimiento {
  id: string;
  type: TipoMovimiento;
  quantity: number;
  balanceAfter: number;
  unitCost: number | null;
  note: string;
  createdAt: string;
  variant: {
    sku: string;
    size: string;
    color: string;
    product: { reference: string; name: string };
  };
  warehouse: { code: string; name: string };
  user: { name: string } | null;
  purchase: { id: string; number: number } | null;
  order: { id: string; number: number } | null;
}

export interface Alerta {
  variantId: string;
  sku: string;
  reference: string;
  name: string;
  size: string;
  color: string;
  minStock: number;
  available: number;
}

// ---------- Compras ----------

export interface Proveedor {
  id: string;
  name: string;
  ruc: string;
  contact: string;
  phone: string;
  email: string;
  city: string;
  purchaseCount: number;
  purchasedTotal: number;
  lastPurchase: string | null;
}

export type EstadoCompra = "ORDERED" | "RECEIVED" | "CANCELLED";

export interface CompraEnLista {
  id: string;
  number: number;
  status: EstadoCompra;
  invoice: string;
  subtotal: number;
  expensesTotal: number;
  createdAt: string;
  receivedAt: string | null;
  supplier: { name: string };
  warehouse: { code: string; name: string };
  units: number;
  _count: { items: number };
}

export interface Compra {
  id: string;
  number: number;
  status: EstadoCompra;
  invoice: string;
  notes: string;
  subtotal: number;
  expensesTotal: number;
  createdAt: string;
  receivedAt: string | null;
  supplier: { id: string; name: string; ruc: string; city: string };
  warehouse: Bodega;
  createdBy: { name: string } | null;
  expenses: { id: string; concept: string; amount: number }[];
  items: {
    id: string;
    variantId: string;
    quantity: number;
    unitCost: number;
    landedCost: number | null;
    variant: {
      sku: string;
      size: string;
      color: string;
      avgCost: number;
      product: { id: string; reference: string; name: string };
    };
  }[];
}

// ---------- Ventas ----------

export interface ListaPrecios {
  id: string;
  name: string;
  description: string;
  _count: { customers: number };
  products: {
    product: { id: string; reference: string; name: string };
    tiers: Tramo[];
  }[];
}

export interface Cliente {
  id: string;
  name: string;
  document: string;
  contact: string;
  phone: string;
  email: string;
  city: string;
  discount: number;
  priceListId: string;
  priceList: { id: string; name: string };
  orderCount: number;
  pendingCount: number;
  salesTotal: number;
  lastOrder: string | null;
}

export type EstadoPedido = "PENDING" | "DISPATCHED" | "CANCELLED";

export interface PedidoEnLista {
  id: string;
  number: number;
  status: EstadoPedido;
  total: number;
  createdAt: string;
  dispatchedAt: string | null;
  customer: { name: string; city: string };
  warehouse: { code: string };
  units: number;
}

export interface Pedidos extends Pagina<PedidoEnLista> {
  counts: Partial<Record<EstadoPedido, number>>;
}

export interface Pedido {
  id: string;
  number: number;
  status: EstadoPedido;
  subtotal: number;
  discountPct: number;
  discount: number;
  total: number;
  costTotal: number | null;
  notes: string;
  createdAt: string;
  dispatchedAt: string | null;
  cancelledAt: string | null;
  customer: {
    id: string;
    name: string;
    document: string;
    city: string;
    phone: string;
  };
  warehouse: Bodega;
  priceList: { id: string; name: string };
  createdBy: { name: string } | null;
  items: {
    id: string;
    variantId: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    unitCost: number | null;
    variant: {
      sku: string;
      size: string;
      color: string;
      product: { id: string; reference: string; name: string };
    };
  }[];
}

export interface Cotizacion {
  priceList: { id: string; name: string };
  lines: {
    variantId: string;
    sku: string;
    label: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    available: number;
  }[];
  subtotal: number;
  discountPct: number;
  discount: number;
  total: number;
}

// ---------- Reportes ----------

export interface Inicio {
  today: string;
  stock: { units: number; reserved: number; value: number | null };
  pending: { count: number; total: number };
  month: {
    orders: number;
    total: number;
    margin: number | null;
    marginPct: number | null;
  };
  alerts: { count: number; items: Alerta[] };
  salesWeeks: { start: string; total: number; cost: number | null }[];
  recentMovements: Movimiento[];
}

export interface Periodo {
  desde: string;
  hasta: string;
  days: number;
}

export interface Valorizado {
  items: {
    productId: string;
    reference: string;
    name: string;
    category: string;
    units: number;
    reserved: number;
    value: number;
    avgCost: number;
  }[];
  total: { units: number; reserved: number; value: number };
  byCategory: { category: string; units: number; value: number }[];
}

export interface Rotacion {
  period: Periodo;
  items: {
    productId: string;
    reference: string;
    name: string;
    category: string;
    sold: number;
    startStock: number;
    endStock: number;
    onHand: number;
    rotation: number;
    daysOfStock: number | null;
    class: string;
  }[];
}

export interface Rentabilidad {
  period: Periodo;
  items: {
    productId: string;
    reference: string;
    name: string;
    category: string;
    units: number;
    revenue: number;
    cost: number;
    margin: number;
    marginPct: number;
    avgPrice: number;
  }[];
  total: {
    units: number;
    revenue: number;
    cost: number;
    margin: number;
    marginPct: number;
  };
}

export interface HistorialCompras {
  period: Periodo;
  items: {
    id: string;
    code: string;
    receivedAt: string;
    supplier: string;
    warehouse: string;
    invoice: string;
    units: number;
    subtotal: number;
    expenses: number;
    total: number;
  }[];
  total: { units: number; subtotal: number; expenses: number; total: number };
}

export interface HistorialVentas {
  period: Periodo;
  items: {
    id: string;
    code: string;
    createdAt: string;
    customer: string;
    city: string;
    status: string;
    units: number;
    subtotal: number;
    discount: number;
    total: number;
    cost: number | null;
    margin: number | null;
  }[];
  total: { units: number; subtotal: number; discount: number; total: number };
}

// ---------- Administración ----------

export interface UsuarioAdmin {
  id: string;
  name: string;
  email: string;
  active: boolean;
  createdAt: string;
  role: { id: string; name: string };
  lastActivity: string | null;
}

export interface Rol {
  id: string;
  name: string;
  description: string;
  system: boolean;
  users: number;
  permissions: Record<Modulo, Nivel>;
}

export interface Actividad {
  id: string;
  module: Modulo;
  action: string;
  summary: string;
  createdAt: string;
  user: { name: string; role: { name: string } } | null;
}
