"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export type Opcion = { clave: string; grupo?: string; titulo: string; detalle?: ReactNode; elegir(): void };

/** Buscador con lista desplegable. `buscar` puede tardar: solo se muestra la última respuesta. */
export function Combo({ etiqueta, placeholder, buscar, autoFocus }: {
  etiqueta: string; placeholder: string; buscar(texto: string): Opcion[] | Promise<Opcion[]>; autoFocus?: boolean;
}) {
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [opciones, setOpciones] = useState<Opcion[]>();
  const [activa, setActiva] = useState(0);
  const lista = useRef<HTMLUListElement>(null);
  const id = useId();
  const ultimaBusqueda = useRef(buscar);
  ultimaBusqueda.current = buscar;

  useEffect(() => {
    if (!abierto) return;
    let vigente = true;
    const r = ultimaBusqueda.current;
    const poner = (o: Opcion[]) => { if (vigente) { setOpciones(o); setActiva(0); } };
    const t = setTimeout(() => Promise.resolve(r(texto.trim())).then(poner, () => poner([])), texto ? 150 : 0);
    return () => { vigente = false; clearTimeout(t); };
  }, [texto, abierto]);

  const elegir = (o: Opcion) => { setTexto(""); setAbierto(false); setOpciones(undefined); o.elegir(); };
  const ir = (n: number) => {
    setActiva(n);
    lista.current?.querySelector(`[data-n="${n}"]`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div className="combo" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAbierto(false); }}>
      <input
        type="search" role="combobox" aria-label={etiqueta} placeholder={placeholder} autoComplete="off" autoFocus={autoFocus}
        aria-expanded={abierto} aria-controls={id} aria-activedescendant={abierto && opciones?.length ? `${id}-${activa}` : undefined}
        value={texto} onFocus={() => setAbierto(true)} onClick={() => setAbierto(true)}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); }}
        onKeyDown={(e) => {
          const n = opciones?.length ?? 0;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!abierto) setAbierto(true);
            else if (n) ir((activa + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
          } else if (e.key === "Enter") {
            e.preventDefault(); // no manda el formulario que lo contiene
            if (abierto && opciones?.[activa]) elegir(opciones[activa]);
          } else if (e.key === "Escape" && abierto) {
            e.preventDefault();
            setAbierto(false);
          }
        }}
      />
      {abierto && opciones && (
        <ul ref={lista} id={id} role="listbox" aria-label="Opciones">
          {opciones.map((o, n) => [
            o.grupo && o.grupo !== opciones[n - 1]?.grupo && <li key={`g-${o.grupo}`} role="presentation" className="grupo">{o.grupo}</li>,
            <li
              key={o.clave} id={`${id}-${n}`} data-n={n} role="option" aria-selected={n === activa}
              onMouseDown={(e) => e.preventDefault()} onMouseMove={() => n !== activa && setActiva(n)} onClick={() => elegir(o)}
            >
              <span>{o.titulo}</span>{o.detalle && <small>{o.detalle}</small>}
            </li>,
          ])}
          {!opciones.length && <li role="presentation" className="grupo">Sin resultados</li>}
        </ul>
      )}
    </div>
  );
}
