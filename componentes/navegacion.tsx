"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BuscarCliente } from "./buscar-cliente";
import { usePanel } from "./panel";

const PAGINAS = [["/", "Pedidos"], ["/contactos", "Clientes"], ["/productos", "Productos"], ["/ventas", "Ventas"], ["/propiedades", "Propiedades"], ["/equipo", "Equipo"]] as const;

export function Navegacion() {
  const ruta = usePathname();
  const activa = (p: string) => (p === "/" ? ruta === "/" || ruta.startsWith("/consultas") : ruta.startsWith(p));
  return <nav>{PAGINAS.map(([p, nombre]) => <Link key={p} href={p} aria-current={activa(p) ? "page" : undefined}>{nombre}</Link>)}</nav>;
}

/** Encuentra a un cliente desde cualquier página. */
export function BuscadorGeneral() {
  const { abrir } = usePanel();
  return (
    <div className="general">
      <BuscarCliente
        etiqueta="Buscar cliente en todo el panel" placeholder="Buscar cliente"
        onElegir={(c) => abrir({ cliente: c.id })} onNuevo={() => abrir({ nuevo: "cliente" })}
      />
    </div>
  );
}
