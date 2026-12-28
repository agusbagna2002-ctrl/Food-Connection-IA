"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BuscarCliente } from "./buscar-cliente";
import { usePanel } from "./panel";

const PAGINAS = [["/", "Pedidos"], ["/operacion", "Operación"], ["/contactos", "Clientes"], ["/productos", "Productos"], ["/ventas", "Ventas"]] as const;

export function Navegacion() {
  const ruta = usePathname();
  const activa = (p: string) => (p === "/" ? ruta === "/" || ruta.startsWith("/consultas") : ruta.startsWith(p));
  return <nav>{PAGINAS.map(([p, nombre]) => <Link key={p} href={p} aria-current={activa(p) ? "page" : undefined}>{nombre}</Link>)}</nav>;
}

/** La tuerca del encabezado. Solo la ven los administradores. */
export function Tuerca() {
  const ruta = usePathname();
  const { puede } = usePanel();
  if (!puede("ajustes")) return null;
  return (
    <Link href="/ajustes/propiedades" className="tuerca" aria-label="Ajustes" title="Ajustes" aria-current={ruta.startsWith("/ajustes") ? "page" : undefined}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.8 1.17V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0-1.17-2.8H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 2.8-1.17V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 2.8 1.17l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0 1.17 2.8H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    </Link>
  );
}

const AJUSTES = [["/ajustes/propiedades", "Propiedades"], ["/ajustes/coni", "Probar a Coni"], ["/ajustes/usuarios", "Usuarios"]] as const;
export function SolapasAjustes() {
  const ruta = usePathname();
  return <nav className="solapas" aria-label="Ajustes">{AJUSTES.map(([p, nombre]) => <Link key={p} href={p} aria-current={ruta === p ? "page" : undefined}>{nombre}</Link>)}</nav>;
}

/** Encuentra a un cliente desde cualquier página. */
export function BuscadorGeneral() {
  const { abrir, puede } = usePanel();
  return (
    <div className="general">
      <BuscarCliente
        etiqueta="Buscar cliente en todo el panel" placeholder="Buscar cliente"
        onElegir={(c) => abrir({ cliente: c.id })} onNuevo={puede("cargar") ? () => abrir({ nuevo: "cliente" }) : undefined}
      />
    </div>
  );
}
