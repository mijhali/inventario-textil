import Link from "next/link";
import { cn } from "@/lib/utils";

/** Logo de Telar Índigo: tres hilos de trama y la costura cobre del denim. */
export function Marca({
  claro = false,
  className,
}: {
  claro?: boolean;
  className?: string;
}) {
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2.5 rounded-md", className)}
    >
      <svg viewBox="0 0 32 32" aria-hidden="true" className="size-8 shrink-0">
        <rect
          width="32"
          height="32"
          rx="7"
          fill={claro ? "#2f4b94" : "#1f3a7a"}
        />
        <path
          d="M8 9h16M8 16h16M8 23h16"
          stroke="#dfe6f7"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M12 6v20M20 6v20"
          stroke="#d9934a"
          strokeWidth="2"
          strokeDasharray="2.5 2.5"
        />
      </svg>
      <span className="leading-tight">
        <span
          className={cn(
            "block font-heading text-base font-bold",
            claro ? "text-white" : "text-foreground",
          )}
        >
          Telar Índigo
        </span>
        <span
          className={cn(
            "block text-xs",
            claro ? "text-sidebar-foreground/70" : "text-muted-foreground",
          )}
        >
          Inventario mayorista
        </span>
      </span>
    </Link>
  );
}
