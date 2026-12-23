"use client";

import { LoaderCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { crearCategoria, crearProducto } from "@/app/acciones";
import { avisar } from "@/components/app/avisar";
import { Campo } from "@/components/app/campo";
import { claseSelect } from "@/components/app/filtros";
import { ListaChips } from "@/components/app/lista-chips";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Categoria } from "@/lib/tipos";

const TALLAS_JEAN = ["28", "30", "32", "34", "36"];
const TALLAS_LETRA = ["S", "M", "L", "XL"];
const COLORES = [
  "Azul clásico",
  "Azul oscuro",
  "Negro",
  "Celeste nevado",
  "Blanco",
];

export function FormularioProducto({
  categorias: iniciales,
}: {
  categorias: Categoria[];
}) {
  const [categorias, setCategorias] = useState(iniciales);
  const [datos, setDatos] = useState({
    reference: "",
    name: "",
    description: "",
    categoryId: "",
    minStock: "6",
  });
  const [tallas, setTallas] = useState<string[]>([]);
  const [colores, setColores] = useState<string[]>([]);
  const [nuevaCategoria, setNuevaCategoria] = useState("");
  const [pendiente, iniciar] = useTransition();
  const cambiar =
    (k: keyof typeof datos) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) =>
      setDatos({ ...datos, [k]: e.target.value });
  const total = tallas.length * colores.length;

  return (
    <form
      className="grid gap-6 rounded-xl border bg-card p-4 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          avisar(
            await crearProducto({
              ...datos,
              minStock: Number(datos.minStock) || 0,
              sizes: tallas,
              colors: colores,
            }),
          );
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <Campo id="reference" etiqueta="Referencia" ayuda="Ejemplo: JN-560">
          <Input
            required
            value={datos.reference}
            onChange={cambiar("reference")}
            className="uppercase"
            maxLength={20}
          />
        </Campo>
        <Campo id="name" etiqueta="Nombre">
          <Input
            required
            value={datos.name}
            onChange={cambiar("name")}
            maxLength={120}
            placeholder="Jean recto tiro medio mujer"
          />
        </Campo>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="categoryId" etiqueta="Categoría">
          <select
            required
            value={datos.categoryId}
            onChange={cambiar("categoryId")}
            className={claseSelect}
          >
            <option value="">Elige…</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Campo>
        <div className="grid content-start gap-1.5">
          <span className="text-sm font-medium">¿No está? Crea una</span>
          <div className="flex gap-2">
            <Input
              aria-label="Nombre de la categoría nueva"
              value={nuevaCategoria}
              onChange={(e) => setNuevaCategoria(e.target.value)}
              placeholder="Ej.: Overoles"
            />
            <Button
              type="button"
              variant="outline"
              disabled={!nuevaCategoria.trim() || pendiente}
              onClick={() =>
                iniciar(async () => {
                  const r = await crearCategoria(nuevaCategoria.trim());
                  if (avisar(r) && r.ok) {
                    setCategorias([
                      ...categorias,
                      {
                        id: r.datos.id,
                        name: r.datos.name,
                        _count: { products: 0 },
                      },
                    ]);
                    setDatos((d) => ({ ...d, categoryId: r.datos.id }));
                    setNuevaCategoria("");
                  }
                })
              }
            >
              Crear
            </Button>
          </div>
        </div>
      </div>
      <Campo id="description" etiqueta="Descripción" opcional>
        <Textarea
          value={datos.description}
          onChange={cambiar("description")}
          rows={2}
          maxLength={1000}
          placeholder="Tela, corte, detalles"
        />
      </Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="tallas" etiqueta="Tallas">
          <ListaChips
            id="tallas"
            valores={tallas}
            onChange={setTallas}
            sugerencias={tallas.length ? [] : [...TALLAS_JEAN, ...TALLAS_LETRA]}
            placeholder="32, M…"
          />
        </Campo>
        <Campo id="colores" etiqueta="Colores">
          <ListaChips
            id="colores"
            valores={colores}
            onChange={setColores}
            sugerencias={COLORES}
            placeholder="Azul oscuro…"
          />
        </Campo>
      </div>
      <Campo
        id="minStock"
        etiqueta="Existencia mínima por variante"
        ayuda="Si el disponible (sumando bodegas) baja de este número, aparece en las alertas."
      >
        <Input
          type="number"
          min={0}
          value={datos.minStock}
          onChange={cambiar("minStock")}
          className="w-32"
        />
      </Campo>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="text-sm text-muted-foreground">
          {total
            ? `Se crearán ${total} variantes (${colores.length} colores × ${tallas.length} tallas).`
            : "Agrega tallas y colores."}
        </p>
        <Button type="submit" disabled={pendiente || total === 0}>
          {pendiente && (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          )}
          Crear referencia
        </Button>
      </div>
    </form>
  );
}
