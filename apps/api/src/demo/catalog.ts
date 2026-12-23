// Catálogo, clientes y proveedores de ejemplo. Telar Índigo es una marca
// inventada; las empresas, RUC y personas también son ficticios.

import type { AccessLevel, Module } from "../generated/prisma/client.js";

export const DEMO_PASSWORD_DEFAULT = "telar-demo-2026";

type Perms = Partial<Record<Module, AccessLevel>>;

export const DEMO_ROLES: {
  key: string;
  name: string;
  description: string;
  system?: boolean;
  permissions: Perms;
}[] = [
  {
    key: "admin",
    name: "Administración",
    description: "Acceso total, incluidos usuarios, roles y permisos.",
    system: true,
    permissions: {
      PRODUCTS: "EDIT",
      INVENTORY: "EDIT",
      PURCHASES: "EDIT",
      SALES: "EDIT",
      REPORTS: "VIEW",
      ADMIN: "EDIT",
    },
  },
  {
    key: "gerencia",
    name: "Gerencia",
    description:
      "Ve todo, incluidos costos, márgenes y el registro de actividad. No cambia datos.",
    permissions: {
      PRODUCTS: "VIEW",
      INVENTORY: "VIEW",
      PURCHASES: "VIEW",
      SALES: "VIEW",
      REPORTS: "VIEW",
      ADMIN: "VIEW",
    },
  },
  {
    key: "compras",
    name: "Compras",
    description:
      "Proveedores, compras y costos. Crea referencias y ve el inventario.",
    permissions: {
      PRODUCTS: "EDIT",
      INVENTORY: "VIEW",
      PURCHASES: "EDIT",
      REPORTS: "VIEW",
    },
  },
  {
    key: "ventas",
    name: "Ventas",
    description:
      "Clientes, pedidos y listas de precios. Ve el stock disponible.",
    permissions: { PRODUCTS: "VIEW", INVENTORY: "VIEW", SALES: "EDIT" },
  },
  {
    key: "bodega",
    name: "Bodega",
    description:
      "Entradas, salidas, ajustes y traslados; recibe compras y despacha pedidos.",
    permissions: {
      PRODUCTS: "VIEW",
      INVENTORY: "EDIT",
      PURCHASES: "VIEW",
      SALES: "VIEW",
    },
  },
];

/** Un usuario por rol. La contraseña es SEED_PASSWORD (por defecto telar-demo-2026). */
export const DEMO_USERS = [
  { role: "admin", name: "Carmen Vílchez", email: "admin@telarindigo.pe" },
  { role: "gerencia", name: "Jorge Salazar", email: "gerencia@telarindigo.pe" },
  { role: "compras", name: "Lucía Paredes", email: "compras@telarindigo.pe" },
  { role: "ventas", name: "Diego Ramos", email: "ventas@telarindigo.pe" },
  { role: "bodega", name: "Wilmer Huamán", email: "bodega@telarindigo.pe" },
] as const;

export const DEMO_WAREHOUSES = [
  {
    code: "CEN",
    name: "Bodega Central",
    address: "Av. Los Frutales 1240, Ate, Lima",
  },
  {
    code: "GAM",
    name: "Tienda Gamarra",
    address: "Jr. Gamarra 860, La Victoria, Lima",
  },
];

export const DEMO_CATEGORIES = [
  "Jeans",
  "Casacas",
  "Camisas",
  "Polos",
  "Shorts",
  "Faldas",
];

const JEAN_H = ["28", "30", "32", "34", "36"];
const JEAN_M = ["26", "28", "30", "32"];
const LETRAS = ["S", "M", "L", "XL"];

export interface DemoProduct {
  reference: string;
  name: string;
  category: string;
  description: string;
  sizes: string[];
  colors: string[];
  /** Costo de compra por prenda, en soles. */
  cost: number;
  minStock: number;
  /** Supplier key. */
  supplier: string;
  /** Qué tanto se vende (1 = normal). */
  demand: number;
}

export const DEMO_PRODUCTS: DemoProduct[] = [
  {
    reference: "JN-501",
    name: "Jean clásico recto hombre",
    category: "Jeans",
    description: "Denim 13 oz, 5 bolsillos, corte recto.",
    sizes: JEAN_H,
    colors: ["Azul clásico", "Azul oscuro", "Negro"],
    cost: 32,
    minStock: 12,
    supplier: "pacifico",
    demand: 1.6,
  },
  {
    reference: "JN-510",
    name: "Jean slim fit hombre",
    category: "Jeans",
    description: "Denim con 2 % de elastano, pierna entallada.",
    sizes: JEAN_H,
    colors: ["Azul oscuro", "Negro", "Gris humo"],
    cost: 35,
    minStock: 10,
    supplier: "pacifico",
    demand: 1.3,
  },
  {
    reference: "JN-520",
    name: "Jean mom fit mujer",
    category: "Jeans",
    description: "Tiro alto, pierna relajada y bota recta.",
    sizes: JEAN_M,
    colors: ["Celeste nevado", "Azul clásico"],
    cost: 33,
    minStock: 12,
    supplier: "pacifico",
    demand: 1.5,
  },
  {
    reference: "JN-530",
    name: "Jean skinny tiro alto mujer",
    category: "Jeans",
    description: "Denim stretch, pretina alta.",
    sizes: JEAN_M,
    colors: ["Azul oscuro", "Negro", "Celeste nevado"],
    cost: 31,
    minStock: 12,
    supplier: "pacifico",
    demand: 1.4,
  },
  {
    reference: "JN-540",
    name: "Jean wide leg mujer",
    category: "Jeans",
    description: "Pierna ancha, largo completo.",
    sizes: JEAN_M,
    colors: ["Azul clásico", "Crudo"],
    cost: 38,
    minStock: 8,
    supplier: "pacifico",
    demand: 0.9,
  },
  {
    reference: "JN-550",
    name: "Jean cargo unisex",
    category: "Jeans",
    description: "Bolsillos laterales, denim rígido.",
    sizes: ["28", "30", "32", "34"],
    colors: ["Negro", "Verde olivo"],
    cost: 40,
    minStock: 6,
    supplier: "pacifico",
    demand: 0.5,
  },
  {
    reference: "CS-601",
    name: "Casaca denim clásica",
    category: "Casacas",
    description: "Botones metálicos, dos bolsillos de pecho.",
    sizes: LETRAS,
    colors: ["Azul clásico", "Negro"],
    cost: 58,
    minStock: 6,
    supplier: "pacifico",
    demand: 0.6,
  },
  {
    reference: "CS-610",
    name: "Casaca denim oversize mujer",
    category: "Casacas",
    description: "Corte amplio, hombro caído.",
    sizes: ["S", "M", "L"],
    colors: ["Celeste nevado"],
    cost: 62,
    minStock: 5,
    supplier: "pacifico",
    demand: 0.4,
  },
  {
    reference: "CM-701",
    name: "Camisa denim manga larga",
    category: "Camisas",
    description: "Denim liviano de 6 oz, botones a presión.",
    sizes: LETRAS,
    colors: ["Celeste", "Azul oscuro"],
    cost: 36,
    minStock: 6,
    supplier: "santaclara",
    demand: 0.6,
  },
  {
    reference: "PL-210",
    name: "Polo básico algodón peinado",
    category: "Polos",
    description: "Algodón peinado 30/1, cuello redondo.",
    sizes: LETRAS,
    colors: ["Blanco", "Negro", "Gris melange", "Azul marino"],
    cost: 12,
    minStock: 18,
    supplier: "algodonera",
    demand: 1.8,
  },
  {
    reference: "PL-220",
    name: "Polo oversize estampado",
    category: "Polos",
    description: "Estampado frontal al agua, tela de 200 g.",
    sizes: LETRAS,
    colors: ["Negro", "Crudo"],
    cost: 16,
    minStock: 10,
    supplier: "algodonera",
    demand: 1,
  },
  {
    reference: "SH-801",
    name: "Short denim mujer",
    category: "Shorts",
    description: "Basta deshilachada, tiro alto.",
    sizes: JEAN_M,
    colors: ["Celeste nevado", "Azul clásico"],
    cost: 22,
    minStock: 8,
    supplier: "huallaga",
    demand: 0.8,
  },
  {
    reference: "SH-810",
    name: "Bermuda denim hombre",
    category: "Shorts",
    description: "Largo a la rodilla, 5 bolsillos.",
    sizes: JEAN_H,
    colors: ["Azul clásico", "Negro"],
    cost: 26,
    minStock: 6,
    supplier: "huallaga",
    demand: 0.6,
  },
  {
    reference: "FD-901",
    name: "Falda denim corta",
    category: "Faldas",
    description: "Línea A, cierre delantero.",
    sizes: ["26", "28", "30"],
    colors: ["Azul clásico", "Negro"],
    cost: 24,
    minStock: 6,
    supplier: "huallaga",
    demand: 0.5,
  },
];

export const DEMO_PRICE_LISTS = [
  {
    key: "mayorista",
    name: "Mayorista",
    description:
      "Boutiques y tiendas. Precio por docena y por 4 docenas de la misma referencia.",
  },
  {
    key: "distribuidor",
    name: "Distribuidor",
    description:
      "Distribuidores de provincia. Mejor precio desde 2 y 8 docenas.",
  },
  {
    key: "tienda",
    name: "Tienda",
    description: "Venta por unidad en la tienda de Gamarra.",
  },
];

/** Tramos de precio (en soles) a partir del costo. */
export function demoTiers(cost: number) {
  const round = (n: number) => Math.round(n);
  const mayor = round(cost * 1.7);
  const dist = round(cost * 1.52);
  return {
    mayorista: [
      { minQty: 1, price: mayor },
      { minQty: 12, price: round(mayor * 0.95) },
      { minQty: 48, price: round(mayor * 0.9) },
    ],
    distribuidor: [
      { minQty: 1, price: dist },
      { minQty: 24, price: round(dist * 0.95) },
      { minQty: 96, price: round(dist * 0.91) },
    ],
    tienda: [{ minQty: 1, price: round(cost * 2.2) - 0.1 }],
  };
}

export const DEMO_SUPPLIERS = [
  {
    key: "pacifico",
    name: "Denim del Pacífico S.A.C.",
    ruc: "20999000011",
    contact: "Raúl Medina",
    phone: "01 555 0101",
    email: "ventas@denimpacifico.example",
    city: "Lima",
  },
  {
    key: "algodonera",
    name: "Algodonera del Norte S.A.C.",
    ruc: "20999000022",
    contact: "Sofía Chávez",
    phone: "044 555 020",
    email: "pedidos@algodoneranorte.example",
    city: "Trujillo",
  },
  {
    key: "huallaga",
    name: "Confecciones Huallaga E.I.R.L.",
    ruc: "20999000033",
    contact: "Marco Tello",
    phone: "062 555 030",
    email: "contacto@huallaga.example",
    city: "Huánuco",
  },
  {
    key: "santaclara",
    name: "Camisería Santa Clara S.A.C.",
    ruc: "20999000044",
    contact: "Elena Rojas",
    phone: "01 555 0404",
    email: "ventas@santaclara.example",
    city: "Lima",
  },
];

export const DEMO_CUSTOMERS = [
  {
    name: "Boutique Mariela",
    document: "10999000101",
    contact: "Mariela Poma",
    city: "Huancayo",
    list: "mayorista",
    discount: 0,
    weight: 3,
  },
  {
    name: "Moda Joven Chiclayo S.A.C.",
    document: "20999000102",
    contact: "Kevin Díaz",
    city: "Chiclayo",
    list: "distribuidor",
    discount: 3,
    weight: 3,
  },
  {
    name: "Distribuidora Sol de Arequipa E.I.R.L.",
    document: "20999000103",
    contact: "Patricia Cáceres",
    city: "Arequipa",
    list: "distribuidor",
    discount: 5,
    weight: 4,
  },
  {
    name: "Denim Store Trujillo",
    document: "10999000104",
    contact: "Luis Alva",
    city: "Trujillo",
    list: "mayorista",
    discount: 0,
    weight: 2,
  },
  {
    name: "Comercial Yuli",
    document: "10999000105",
    contact: "Yuli Mamani",
    city: "Cusco",
    list: "mayorista",
    discount: 2,
    weight: 2,
  },
  {
    name: "Variedades Rocío",
    document: "10999000106",
    contact: "Rocío Saavedra",
    city: "Piura",
    list: "mayorista",
    discount: 0,
    weight: 2,
  },
  {
    name: "Inversiones Moda Total S.A.C.",
    document: "20999000107",
    contact: "Andrés Lozano",
    city: "Lima",
    list: "distribuidor",
    discount: 5,
    weight: 3,
  },
  {
    name: "Boutique Kiara",
    document: "10999000108",
    contact: "Kiara Uribe",
    city: "Ica",
    list: "mayorista",
    discount: 0,
    weight: 1,
  },
  {
    name: "Selva Moda E.I.R.L.",
    document: "20999000109",
    contact: "Óscar Pinedo",
    city: "Tarapoto",
    list: "distribuidor",
    discount: 3,
    weight: 2,
  },
  {
    name: "Clientes de mostrador",
    document: "00000001",
    contact: "",
    city: "Lima",
    list: "tienda",
    discount: 0,
    weight: 2,
  },
];
