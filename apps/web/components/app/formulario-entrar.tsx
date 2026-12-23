"use client";

import { LoaderCircle } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { abrirSesion } from "@/app/acciones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorApi, pedir } from "@/lib/api";

/** Las cuentas de la demo, una por rol: también están en el README. */
const DEMO = [
  {
    rol: "Administración",
    email: "admin@telarindigo.pe",
    ve: "Todo, con usuarios y permisos",
  },
  {
    rol: "Gerencia",
    email: "gerencia@telarindigo.pe",
    ve: "Todo en solo lectura",
  },
  {
    rol: "Compras",
    email: "compras@telarindigo.pe",
    ve: "Proveedores, compras y costos",
  },
  {
    rol: "Ventas",
    email: "ventas@telarindigo.pe",
    ve: "Clientes, pedidos y precios",
  },
  {
    rol: "Bodega",
    email: "bodega@telarindigo.pe",
    ve: "Movimientos, recepción y despacho",
  },
];
const CLAVE_DEMO = "telar-demo-2026";

const leerParametros = () => window.location.search;
const sinParametros = () => "";
const nadaQueEscuchar = () => () => {};

export function FormularioEntrar() {
  const busqueda = useSyncExternalStore(
    nadaQueEscuchar,
    leerParametros,
    sinParametros,
  );
  const vencida = new URLSearchParams(busqueda).has("vencida");
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const aviso =
    error ??
    (vencida ? "Tu sesión venció. Vuelve a entrar para seguir." : null);

  const entrar = async (correo: string, contrasena: string) => {
    setEnviando(true);
    setError(null);
    try {
      const { accessToken } = await pedir<{ accessToken: string }>(
        "/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ email: correo, password: contrasena }),
        },
      );
      const volver = new URLSearchParams(busqueda).get("volver");
      const resultado = await abrirSesion(accessToken, volver ?? undefined);
      if (resultado && !resultado.ok) setError(resultado.error);
    } catch (e) {
      unstable_rethrow(e);
      setError(
        e instanceof ErrorApi
          ? e.message
          : "No pudimos iniciar la sesión. Inténtalo de nuevo.",
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void entrar(email, clave);
        }}
        className="mt-6 grid gap-4"
      >
        <div className="grid gap-2">
          <Label htmlFor="email">Correo</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="clave">Contraseña</Label>
          <Input
            id="clave"
            type="password"
            autoComplete="current-password"
            required
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
        </div>
        {aviso && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive"
          >
            {aviso}
          </p>
        )}
        <Button type="submit" size="lg" disabled={enviando}>
          {enviando && (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          )}
          Entrar
        </Button>
      </form>

      <div className="mt-8 rounded-xl border border-dashed bg-card p-4 text-sm">
        <p className="font-semibold">¿Vienes a ver la demo?</p>
        <p className="mt-1 text-muted-foreground">
          Entra con un rol: cada uno ve y puede hacer cosas distintas.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {DEMO.map((cuenta) => (
            <Button
              key={cuenta.email}
              type="button"
              variant="outline"
              disabled={enviando}
              className="h-auto justify-start py-2 text-left whitespace-normal"
              onClick={() => {
                setEmail(cuenta.email);
                setClave(CLAVE_DEMO);
                void entrar(cuenta.email, CLAVE_DEMO);
              }}
            >
              <span>
                <span className="block font-semibold">{cuenta.rol}</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  {cuenta.ve}
                </span>
              </span>
            </Button>
          ))}
        </div>
      </div>
    </>
  );
}
