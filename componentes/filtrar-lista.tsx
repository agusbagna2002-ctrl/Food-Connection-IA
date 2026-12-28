"use client";

import { useState, type ReactNode } from "react";
import { plano } from "./formato";

/** Muestra solo los grupos y elementos que contienen lo buscado. */
export function FiltrarLista({ grupos, placeholder }: { placeholder: string; grupos: { titulo: string; elementos: { clave: string; buscable: string; vista: ReactNode }[] }[] }) {
  const [texto, setTexto] = useState("");
  const palabras = plano(texto).split(/\s+/).filter(Boolean);
  const visibles = grupos
    .map((g) => ({ ...g, elementos: g.elementos.filter((e) => { const t = plano(`${g.titulo} ${e.buscable}`); return palabras.every((p) => t.includes(p)); }) }))
    .filter((g) => g.elementos.length);
  return (
    <>
      <div className="herramientas"><input type="search" aria-label={placeholder} placeholder={placeholder} value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
      {visibles.map((g) => <section key={g.titulo}><h2 className="separador">{g.titulo}</h2>{g.elementos.map((e) => <div key={e.clave}>{e.vista}</div>)}</section>)}
      {!visibles.length && <p className="tenue vacio">No hay nada con esa búsqueda.</p>}
    </>
  );
}
