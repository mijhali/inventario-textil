"use client";

import { LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import {
  agregarVariantes,
  guardarPrecios,
  guardarProducto,
  guardarVariante,
} from "@/app/acciones";
import { avisar } from "@/components/app/avisar";
import { Campo } from "@/components/app/campo";
import { claseSelect } from "@/components/app/filtros";
import { ListaChips } from "@/components/app/lista-chips";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { aCentimos, aSoles, precio } from "@/lib/formato";
import type { Categoria, Producto, Tramo } from "@/lib/tipos";
import { cn } from "@/lib/utils";

export function EditarProducto({
  producto,
  categorias,
}: {
  producto: Producto;
  categorias: Categoria[];
}) {
  const [abierto, setAbierto] = useState(false);
  const [datos, setDatos] = useState({
    name: producto.name,
    description: producto.description,
    categoryId: producto.category.id,
    active: producto.active,
  });
  const [pendiente, iniciar] = useTransition();
  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Pencil aria-hidden="true" /> Editar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar {producto.reference}</DialogTitle>
          <DialogDescription>
            La referencia y los SKU no cambian.
          </DialogDescription>
        </DialogHeader>
        <form
          id="editar-producto"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            iniciar(async () => {
              if (avisar(await guardarProducto(producto.id, datos)))
                setAbierto(false);
            });
          }}
        >
          <Campo id="p-nombre" etiqueta="Nombre">
            <Input
              required
              value={datos.name}
              onChange={(e) => setDatos({ ...datos, name: e.target.value })}
            />
          </Campo>
          <Campo id="p-cat" etiqueta="Categoría">
            <select
              value={datos.categoryId}
              onChange={(e) =>
                setDatos({ ...datos, categoryId: e.target.value })
              }
              className={claseSelect}
            >
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="p-desc" etiqueta="Descripción" opcional>
            <Textarea
              rows={3}
              value={datos.description}
              onChange={(e) =>
                setDatos({ ...datos, description: e.target.value })
              }
            />
          </Campo>
          <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
            <span>
              <span className="block font-medium">Activa</span>
              <span className="text-muted-foreground">
                Una referencia inactiva no aparece al armar pedidos ni compras.
              </span>
            </span>
            <Switch
              checked={datos.active}
              onCheckedChange={(active) => setDatos({ ...datos, active })}
            />
          </label>
        </form>
        <DialogFooter>
          <Button type="submit" form="editar-producto" disabled={pendiente}>
            {pendiente && (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            )}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AgregarVariantes({ productoId }: { productoId: string }) {
  const [abierto, setAbierto] = useState(false);
  const [tallas, setTallas] = useState<string[]>([]);
  const [colores, setColores] = useState<string[]>([]);
  const [minimo, setMinimo] = useState("6");
  const [pendiente, iniciar] = useTransition();
  return (
    <Dialog open={abierto} onOpenChange={setAbierto}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-9">
          <Plus aria-hidden="true" /> Tallas o colores
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Agregar variantes</DialogTitle>
          <DialogDescription>
            Se crean las combinaciones que todavía no existen. Para un color
            nuevo, escribe también las tallas que tendrá.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Campo id="v-tallas" etiqueta="Tallas">
            <ListaChips id="v-tallas" valores={tallas} onChange={setTallas} />
          </Campo>
          <Campo id="v-colores" etiqueta="Colores">
            <ListaChips
              id="v-colores"
              valores={colores}
              onChange={setColores}
            />
          </Campo>
          <Campo id="v-min" etiqueta="Mínimo de las nuevas">
            <Input
              type="number"
              min={0}
              value={minimo}
              onChange={(e) => setMinimo(e.target.value)}
              className="w-28"
            />
          </Campo>
        </div>
        <DialogFooter>
          <Button
            disabled={pendiente || !tallas.length || !colores.length}
            onClick={() =>
              iniciar(async () => {
                if (
                  avisar(
                    await agregarVariantes(productoId, {
                      sizes: tallas,
                      colors: colores,
                      minStock: Number(minimo) || 0,
                    }),
                  )
                ) {
                  setAbierto(false);
                  setTallas([]);
                  setColores([]);
                }
              })
            }
          >
            {pendiente && (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            )}
            Agregar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** El mínimo se edita en la misma tabla y se guarda al salir del campo. */
export function MinimoVariante({
  id,
  minimo,
  bajo,
}: {
  id: string;
  minimo: number;
  bajo: boolean;
}) {
  const [valor, setValor] = useState(String(minimo));
  const [pendiente, iniciar] = useTransition();
  const guardar = () => {
    const n = Number(valor);
    if (!Number.isInteger(n) || n < 0 || n === minimo)
      return setValor(String(minimo));
    iniciar(async () => {
      if (
        !avisar(
          await guardarVariante(id, { minStock: n }, `Mínimo cambiado a ${n}.`),
        )
      )
        setValor(String(minimo));
    });
  };
  return (
    <Input
      type="number"
      min={0}
      aria-label="Existencia mínima"
      value={valor}
      disabled={pendiente}
      onChange={(e) => setValor(e.target.value)}
      onBlur={guardar}
      onKeyDown={(e) =>
        e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()
      }
      className={cn(
        "ml-auto h-8 w-20 text-right tabular-nums md:h-8",
        bajo && "border-aviso text-aviso",
      )}
    />
  );
}

export function EditorPrecios({
  productoId,
  lista,
  editable,
}: {
  productoId: string;
  lista: { priceListId: string; name: string; tiers: Tramo[] };
  editable: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const [filas, setFilas] = useState(
    lista.tiers.map((t) => ({
      minQty: String(t.minQty),
      price: aSoles(t.price),
    })),
  );
  const [pendiente, iniciar] = useTransition();

  if (!editando) {
    return (
      <div className="rounded-lg border">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-semibold">{lista.name}</span>
          {editable && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8"
              onClick={() => setEditando(true)}
            >
              <Pencil aria-hidden="true" /> Editar
            </Button>
          )}
        </div>
        {lista.tiers.length === 0 ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">
            Sin precio en esta lista: no se puede vender a sus clientes.
          </p>
        ) : (
          <ul className="divide-y text-sm">
            {lista.tiers.map((t) => (
              <li key={t.minQty} className="flex justify-between px-3 py-1.5">
                <span className="text-muted-foreground">
                  {t.minQty === 1
                    ? "Desde 1 prenda"
                    : `Desde ${t.minQty} prendas`}
                </span>
                <span className="font-semibold tabular-nums">
                  {precio(t.price)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const guardar = () => {
    const tiers = filas.map((f) => ({
      minQty: Number(f.minQty),
      price: aCentimos(f.price),
    }));
    if (
      tiers.some((t) => !Number.isInteger(t.minQty) || t.minQty < 1 || !t.price)
    ) {
      avisar({
        ok: false,
        error: "Revisa las cantidades (enteros desde 1) y los precios.",
      });
      return;
    }
    iniciar(async () => {
      if (
        avisar(
          await guardarPrecios(
            productoId,
            lista.priceListId,
            (tiers as Tramo[]).sort((a, b) => a.minQty - b.minQty),
          ),
        )
      )
        setEditando(false);
    });
  };

  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 text-sm font-semibold">{lista.name}</p>
      <div className="grid gap-2">
        {filas.map((f, i) => (
          <div key={i} className="flex items-center gap-2">
            <label className="grid flex-1 gap-1 text-xs text-muted-foreground">
              Desde (prendas)
              <Input
                type="number"
                min={1}
                value={f.minQty}
                disabled={i === 0}
                onChange={(e) =>
                  setFilas(
                    filas.map((x, j) =>
                      j === i ? { ...x, minQty: e.target.value } : x,
                    ),
                  )
                }
                className="h-9"
              />
            </label>
            <label className="grid flex-1 gap-1 text-xs text-muted-foreground">
              Precio S/
              <Input
                inputMode="decimal"
                value={f.price}
                onChange={(e) =>
                  setFilas(
                    filas.map((x, j) =>
                      j === i ? { ...x, price: e.target.value } : x,
                    ),
                  )
                }
                className="h-9"
              />
            </label>
            <Button
              variant="ghost"
              size="icon"
              className="mt-4 size-9"
              aria-label="Quitar tramo"
              disabled={i === 0}
              onClick={() => setFilas(filas.filter((_, j) => j !== i))}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          onClick={() =>
            setFilas(
              filas.length
                ? [...filas, { minQty: "", price: "" }]
                : [{ minQty: "1", price: "" }],
            )
          }
        >
          <Plus aria-hidden="true" /> Tramo
        </Button>
        <span className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-9"
            onClick={() => setEditando(false)}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            className="h-9"
            onClick={guardar}
            disabled={pendiente}
          >
            Guardar
          </Button>
        </span>
      </div>
    </div>
  );
}
