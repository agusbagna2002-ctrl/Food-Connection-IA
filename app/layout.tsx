import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter, Playfair_Display } from "next/font/google";
import "./estilos.css";

const texto = Inter({ subsets: ["latin"], variable: "--texto" });
const titulos = Playfair_Display({ subsets: ["latin"], variable: "--titulos" });

export const metadata: Metadata = { title: "Food Connection", robots: { index: false } };

export default function Raiz({ children }: { children: ReactNode }) {
  return <html lang="es-AR" className={`${texto.variable} ${titulos.variable}`}><body>{children}</body></html>;
}
