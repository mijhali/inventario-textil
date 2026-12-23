import type { Modulo, Nivel, Usuario } from "./tipos";

export type Icono =
  | "inicio"
  | "productos"
  | "existencias"
  | "movimientos"
  | "compras"
  | "proveedores"
  | "pedidos"
  | "clientes"
  | "listas"
  | "reportes"
  | "usuarios"
  | "roles"
  | "actividad";

export interface Enlace {
  href: string;
  texto: string;
  icono: Icono;
}

export interface Grupo {
  titulo?: string;
  enlaces: Enlace[];
}

type Req = [Modulo, Exclude<Nivel, "NONE">][];
const RANGO: Record<Nivel, number> = { NONE: 0, VIEW: 1, EDIT: 2 };
const alcanza = (u: Usuario, req: Req) =>
  req.length === 0 || req.some(([m, n]) => RANGO[u.permissions[m]] >= RANGO[n]);

const MENU: { titulo?: string; enlaces: (Enlace & { req: Req })[] }[] = [
  {
    enlaces: [
      { href: "/", texto: "Inicio", icono: "inicio", req: [] },
      {
        href: "/productos",
        texto: "Productos",
        icono: "productos",
        req: [["PRODUCTS", "VIEW"]],
      },
    ],
  },
  {
    titulo: "Inventario",
    enlaces: [
      {
        href: "/inventario",
        texto: "Existencias",
        icono: "existencias",
        req: [
          ["INVENTORY", "VIEW"],
          ["SALES", "VIEW"],
          ["PURCHASES", "VIEW"],
        ],
      },
      {
        href: "/inventario/movimientos",
        texto: "Movimientos",
        icono: "movimientos",
        req: [["INVENTORY", "VIEW"]],
      },
    ],
  },
  {
    titulo: "Compras",
    enlaces: [
      {
        href: "/compras",
        texto: "Compras",
        icono: "compras",
        req: [
          ["PURCHASES", "VIEW"],
          ["INVENTORY", "EDIT"],
        ],
      },
      {
        href: "/compras/proveedores",
        texto: "Proveedores",
        icono: "proveedores",
        req: [["PURCHASES", "VIEW"]],
      },
    ],
  },
  {
    titulo: "Ventas",
    enlaces: [
      {
        href: "/ventas",
        texto: "Pedidos",
        icono: "pedidos",
        req: [
          ["SALES", "VIEW"],
          ["INVENTORY", "VIEW"],
        ],
      },
      {
        href: "/ventas/clientes",
        texto: "Clientes",
        icono: "clientes",
        req: [["SALES", "VIEW"]],
      },
      {
        href: "/ventas/listas",
        texto: "Listas de precios",
        icono: "listas",
        req: [["SALES", "VIEW"]],
      },
    ],
  },
  {
    titulo: "Análisis",
    enlaces: [
      {
        href: "/reportes",
        texto: "Reportes",
        icono: "reportes",
        req: [["REPORTS", "VIEW"]],
      },
    ],
  },
  {
    titulo: "Administración",
    enlaces: [
      {
        href: "/admin/usuarios",
        texto: "Usuarios",
        icono: "usuarios",
        req: [["ADMIN", "EDIT"]],
      },
      {
        href: "/admin/roles",
        texto: "Roles y permisos",
        icono: "roles",
        req: [["ADMIN", "EDIT"]],
      },
      {
        href: "/admin/actividad",
        texto: "Actividad",
        icono: "actividad",
        req: [["ADMIN", "VIEW"]],
      },
    ],
  },
];

/** El menú con solo lo que el rol del usuario puede ver. */
export function menuPara(usuario: Usuario): Grupo[] {
  return MENU.map((g) => ({
    titulo: g.titulo,
    enlaces: g.enlaces
      .filter((e) => alcanza(usuario, e.req))
      .map((e) => ({ href: e.href, texto: e.texto, icono: e.icono })),
  })).filter((g) => g.enlaces.length > 0);
}
