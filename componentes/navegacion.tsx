"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGINAS = [["/", "Pedidos"], ["/contactos", "Clientes"], ["/productos", "Productos"], ["/ventas", "Ventas"], ["/equipo", "Equipo"]] as const;

export function Navegacion() {
  const ruta = usePathname();
  const activa = (p: string) => (p === "/" ? ruta === "/" || ruta.startsWith("/consultas") : ruta.startsWith(p));
  return <nav>{PAGINAS.map(([p, nombre]) => <Link key={p} href={p} aria-current={activa(p) ? "page" : undefined}>{nombre}</Link>)}</nav>;
}
