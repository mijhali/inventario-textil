"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Escribe un valor y Enter (o coma) para agregarlo: tallas, colores. */
export function ListaChips({
  id,
  valores,
  onChange,
  sugerencias = [],
  placeholder,
}: {
  id: string;
  valores: string[];
  onChange: (v: string[]) => void;
  sugerencias?: string[];
  placeholder?: string;
}) {
  const [texto, setTexto] = useState("");
  const agregar = (v: string) => {
    const limpio = v.trim();
    if (limpio && !valores.includes(limpio)) onChange([...valores, limpio]);
    setTexto("");
  };
  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <Input
          id={id}
          value={texto}
          placeholder={placeholder}
          onChange={(e) =>
            e.target.value.endsWith(",")
              ? agregar(e.target.value.slice(0, -1))
              : setTexto(e.target.value)
          }
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              agregar(texto);
            }
          }}
        />
        <Button type="button" variant="outline" onClick={() => agregar(texto)}>
          Agregar
        </Button>
      </div>
      {valores.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {valores.map((v) => (
            <li
              key={v}
              className="flex items-center gap-1 rounded-full bg-secondary py-1 pr-1 pl-3 text-sm text-secondary-foreground"
            >
              {v}
              <button
                type="button"
                className="grid size-6 place-items-center rounded-full hover:bg-white/60"
                aria-label={`Quitar ${v}`}
                onClick={() => onChange(valores.filter((x) => x !== v))}
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {sugerencias.filter((s) => !valores.includes(s)).length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          Rápido:
          {sugerencias
            .filter((s) => !valores.includes(s))
            .map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChange([...valores, s])}
                className="rounded-full border px-2 py-0.5 hover:bg-muted"
              >
                + {s}
              </button>
            ))}
        </p>
      )}
    </div>
  );
}
