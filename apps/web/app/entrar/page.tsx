import type { Metadata } from "next";
import { Marca } from "@/components/app/marca";
import { FormularioEntrar } from "@/components/app/formulario-entrar";

export const metadata: Metadata = { title: "Entrar" };

export default function PaginaEntrar() {
  return (
    <main className="grid min-h-svh lg:grid-cols-[1fr_1.1fr]">
      <section className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <Marca />
          <h1 className="mt-8 text-2xl font-semibold">Entra al sistema</h1>
          <p className="mt-1 text-muted-foreground">
            Inventario, compras y ventas de la distribuidora.
          </p>
          <FormularioEntrar />
        </div>
      </section>
      <aside className="relative hidden overflow-hidden bg-sidebar text-sidebar-foreground lg:flex lg:flex-col lg:justify-end lg:p-12">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(45deg, #fff 0 1px, transparent 1px 7px), repeating-linear-gradient(-45deg, #9fb3e8 0 1px, transparent 1px 9px)",
          }}
        />
        <div className="relative max-w-md">
          <p className="font-heading text-3xl font-semibold text-white">
            Cada prenda, en qué bodega está y cuánto te costó.
          </p>
          <ul className="mt-6 grid gap-2 text-sm">
            <li>· Stock disponible y comprometido por talla, color y bodega</li>
            <li>· Costo promedio ponderado que se actualiza con cada compra</li>
            <li>· Precios por volumen y márgenes por referencia</li>
            <li>· Dos pedidos a la vez nunca venden la misma última prenda</li>
          </ul>
          <p className="mt-8 text-xs text-sidebar-foreground/60">
            Telar Índigo es una distribuidora inventada: proyecto de portafolio
            de Mijhali.
          </p>
        </div>
      </aside>
    </main>
  );
}
