import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NoEncontrado() {
  return (
    <main className="grid min-h-svh place-items-center px-4 text-center">
      <div>
        <p className="font-heading text-5xl font-bold text-primary">404</p>
        <h1 className="mt-2 text-2xl font-semibold">Esta página no existe</h1>
        <p className="mt-1 text-muted-foreground">
          Quizás el enlace está mal escrito o el registro ya no existe.
        </p>
        <Button asChild className="mt-6">
          <Link href="/">Ir al inicio</Link>
        </Button>
      </div>
    </main>
  );
}
