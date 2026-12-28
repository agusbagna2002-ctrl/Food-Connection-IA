"use client";

import { useState } from "react";
import { cambiarPropia } from "@/app/acciones";
import type { Objeto } from "@/src/cambios";
import {
  comoTexto, conRango, leerRango, porGrupo, VACIO, type Filtros, type OpcionPropiedad, type Propiedad, type Valores,
} from "@/src/propiedades";
import { Dato } from "./dato";
import { useTraer } from "./panel-lateral";

const usePropiedades = (objeto: Objeto) => useTraer<Propiedad[]>(`/api/panel/propiedades/${objeto}`).datos;
const SI_NO = { si: "Sí", no: "No" };
const nombres = (opciones: OpcionPropiedad[]) => Object.fromEntries(opciones.map((o) => [o.valor, o.etiqueta]));
/** Las que se pueden elegir. Una archivada sigue estando si el dato ya la tenía. */
const elegibles = (p: Propiedad, valor?: Valores[string]) =>
  nombres(p.opciones.filter((o) => !o.archivada || (Array.isArray(valor) ? valor.includes(o.valor) : valor === o.valor)));
const conSigno = (p: Propiedad) => p.etiqueta + (p.tipo === "moneda" && !p.etiqueta.includes("$") ? " ($)" : "");

/** Las propiedades que creó el equipo, en una ficha. */
export function DatosPropios({ objeto, id, valores }: { objeto: Objeto; id: string; valores: Valores }) {
  const propiedades = usePropiedades(objeto)?.filter((p) => !p.archivada);
  if (!propiedades?.length) return null;
  return porGrupo(propiedades).map(([grupo, suyas]) => (
    <section key={grupo}>
      <h3>{grupo}</h3>
      <div className="datos">
        {suyas.map((p) => {
          const valor = valores[p.nombre];
          const comunes = { etiqueta: conSigno(p), obligatorio: p.obligatoria, valor: comoTexto(valor), guardar: (v: string) => cambiarPropia(objeto, id, p.nombre, v) };
          if (p.tipo === "multiple") return <Dato key={p.id} {...comunes} multiple opciones={elegibles(p, valor)} />;
          if (p.tipo === "seleccion" || p.tipo === "si_no") return <Dato key={p.id} {...comunes} opciones={{ "": "Sin definir", ...(p.tipo === "si_no" ? SI_NO : elegibles(p, valor)) }} />;
          return <Dato key={p.id} {...comunes} tipo={p.tipo === "moneda" ? "numero" : p.tipo === "numero" ? "decimal" : p.tipo} />;
        })}
      </div>
    </section>
  ));
}

const CAMPO = "propiedades.";
/** Los mismos datos, en un formulario de carga. */
export function CamposPropios({ objeto }: { objeto: Objeto }) {
  const propiedades = usePropiedades(objeto)?.filter((p) => !p.archivada);
  return propiedades?.map((p) => {
    const comunes = { name: CAMPO + p.nombre, required: p.obligatoria };
    const titulo = conSigno(p) + (p.obligatoria ? " *" : "");
    if (p.tipo === "multiple") {
      return (
        <fieldset key={p.id} className="varias">
          <legend>{titulo}</legend>
          {Object.entries(elegibles(p)).map(([v, n]) => <label key={v} className="tilde"><input type="checkbox" name={comunes.name} value={v} />{n}</label>)}
        </fieldset>
      );
    }
    return (
      <label key={p.id}>{titulo}
        {p.tipo === "seleccion" || p.tipo === "si_no" ? (
          <select {...comunes} defaultValue=""><option value="">Sin definir</option>{Object.entries(p.tipo === "si_no" ? SI_NO : elegibles(p)).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
        ) : p.tipo === "largo" ? <textarea {...comunes} rows={3} maxLength={4000} />
          : <input {...comunes} type={p.tipo === "fecha" ? "date" : "text"} inputMode={p.tipo === "moneda" ? "numeric" : p.tipo === "numero" ? "decimal" : undefined} maxLength={p.tipo === "fecha" ? undefined : 300} />}
      </label>
    );
  });
}

/** Lo que se cargó en `CamposPropios`, listo para mandar. */
export function propiasDe(f: FormData): Record<string, string> {
  const r: Record<string, string> = {};
  for (const clave of new Set(f.keys())) if (clave.startsWith(CAMPO)) r[clave.slice(CAMPO.length)] = f.getAll(clave).join(",");
  return r;
}

/** Filtros por las propiedades del equipo. No aparece si no hay ninguna. */
export function FiltrosPropios({ propiedades, filtros, onCambio }: { propiedades: Propiedad[]; filtros: Filtros; onCambio(f: Filtros): void }) {
  const usados = propiedades.filter((p) => filtros[p.nombre]).length;
  const [abierto, setAbierto] = useState(usados > 0);
  if (!propiedades.length) return null;
  const poner = (p: Propiedad, v: string) => {
    const { [p.nombre]: _, ...resto } = filtros;
    onCambio(v ? { ...resto, [p.nombre]: v } : resto);
  };
  return (
    <>
      <button className="secundario" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>Más filtros{usados > 0 && ` (${usados})`}</button>
      {abierto && (
        <div className="filtros-propios">
          {propiedades.map((p) => <Filtro key={p.id} p={p} valor={filtros[p.nombre] ?? ""} poner={(v) => poner(p, v)} />)}
          {usados > 0 && <button className="enlace" onClick={() => onCambio({})}>Limpiar</button>}
        </div>
      )}
    </>
  );
}

function Filtro({ p, valor, poner }: { p: Propiedad; valor: string; poner(v: string): void }) {
  if (conRango(p.tipo)) {
    const [desde, hasta] = leerRango(valor);
    const campo = (cual: string, actual: string, armar: (v: string) => [string, string]) => (
      <Escrito key={cual} etiqueta={`${p.etiqueta}, ${cual}`} placeholder={cual} fecha={p.tipo === "fecha"} valor={actual} poner={(v) => { const r = armar(v); poner(r[0] || r[1] ? r.join("..") : ""); }} />
    );
    return <div className="rango"><span>{conSigno(p)}</span><div>{campo("desde", desde, (v) => [v, hasta])}{campo("hasta", hasta, (v) => [desde, v])}</div></div>;
  }
  if (p.tipo === "texto" || p.tipo === "largo") return <div className="rango"><span>{p.etiqueta}</span><Escrito etiqueta={p.etiqueta} placeholder="Contiene" valor={valor} poner={poner} /></div>;
  return (
    <label>{p.etiqueta}
      <select value={valor} onChange={(e) => poner(e.target.value)}>
        <option value="">Todos</option>
        {Object.entries(p.tipo === "si_no" ? SI_NO : nombres(p.opciones)).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        <option value={VACIO}>Sin completar</option>
      </select>
    </label>
  );
}

/** Se aplica al salir del campo o con Enter. */
function Escrito({ etiqueta, placeholder, valor, poner, fecha }: { etiqueta: string; placeholder: string; valor: string; poner(v: string): void; fecha?: boolean }) {
  return (
    <input
      key={valor} aria-label={etiqueta} placeholder={placeholder} defaultValue={valor} type={fecha ? "date" : "text"} maxLength={100}
      onBlur={(e) => { const v = e.target.value.trim(); if (v !== valor) poner(v); }}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
    />
  );
}
