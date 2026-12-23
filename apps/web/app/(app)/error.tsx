"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPagina({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto grid max-w-md justify-items-center px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold">
        No pudimos cargar esta pantalla
      </h1>
      <p className="mt-2 text-muted-foreground">
        {error.message.includes("conectarnos")
          ? error.message
          : "Algo salió mal. Inténtalo de nuevo en un momento."}
      </p>
      <Button className="mt-6" onClick={reset}>
        Reintentar
      </Button>
    </div>
  );
}
