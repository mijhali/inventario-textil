import type { Metadata, Viewport } from "next";
import { Geist, Space_Grotesk } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const titulos = Space_Grotesk({
  variable: "--fuente-titulos",
  subsets: ["latin"],
});
const texto = Geist({ variable: "--fuente-texto", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Telar Índigo · Inventario mayorista",
    template: "%s · Telar Índigo",
  },
  description:
    "Inventario, compras, costos y ventas de una distribuidora mayorista de ropa (demo de portafolio).",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#1f2d5c" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${titulos.variable} ${texto.variable}`}>
      <body className="min-h-svh antialiased">
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
