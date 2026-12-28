"use client";

import { useId, useState, type ReactNode } from "react";
import { cambiarPropia, type Respuesta } from "@/app/acciones";
import type { Objeto } from "@/src/cambios";
import {
  comoTexto, conRango, enFicha, esDelSistema, leerRango, porGrupo, VACIO, type Filtros, type OpcionPropiedad, type Propiedad, type Valores,
} from "@/src/propiedades";
import { seExige } from "@/src/sistema";
import { Dato } from "./dato";
import { useDefiniciones } from "./definiciones";

const SI_NO = { si: "Sí", no: "No" };
const nombres = (opciones: OpcionPropiedad[]) => Object.fromEntries(opciones.map((o) => [o.valor, o.etiqueta]));
/** Las que se pueden elegir. Una archivada sigue estando si el dato ya la tenía. */
const elegibles = (p: Propiedad, valor?: Valores[string]) =>
  nombres(p.opciones.filter((o) => !o.archivada || (Array.isArray(valor) ? valor.includes(o.valor) : valor === o.valor)));
const conSigno = (p: { etiqueta: string; tipo: string }) => p.etiqueta + (p.tipo.toLowerCase() === "moneda" && !p.etiqueta.includes("$") ? " ($)" : "");

type DatoFicha = { valor: string | number | null; guardar(valor: string): Promise<Respuesta>; vacio?: string; opciones?: Record<string, string> };
const TIPO_DATO: Record<string, "largo" | "fecha" | "numero" | "tel" | "email"> = { "Texto largo": "largo", Fecha: "fecha", Moneda: "numero", Número: "numero", Teléfono: "tel", Mail: "email" };
const SIN_DEFINIR = { "": "Sin definir" };

/** Los datos de una ficha, en el orden y los grupos que eligió el equipo. En `datos` van los que vienen con la app; el que no está, no se muestra. */
export function DatosFicha({ objeto, id, datos, valores, nota }: {
  objeto: Objeto; id: string; datos: Record<string, DatoFicha | false>; valores: Valores; /** Va al pie del grupo que tiene ese dato. */ nota?: { de: string; texto: ReactNode };
}) {
  const { sistema, propias } = useDefiniciones(objeto);
  const visibles = enFicha(sistema, propias).filter((p) => !esDelSistema(p) || datos[p.nombre]);
  return porGrupo(visibles).map(([grupo, suyas]) => (
    <section key={grupo}>
      <h3>{grupo}</h3>
      <div className="datos">
        {suyas.map((p) => {
          if (esDelSistema(p)) {
            const { opciones = p.opciones, ...d } = datos[p.nombre] as DatoFicha;
            const conVacio = opciones && !p.siempre && p.exigible ? { ...SIN_DEFINIR, ...opciones } : opciones;
            return <Dato key={p.id} {...d} etiqueta={conSigno(p)} obligatorio={p.obligatoria} opciones={conVacio} sugerencias={p.sugerencias} tipo={TIPO_DATO[p.tipo]} ancho={p.ancha} />;
          }
          const valor = valores[p.nombre];
          const comunes = { etiqueta: conSigno(p), obligatorio: p.obligatoria, valor: comoTexto(valor), guardar: (v: string) => cambiarPropia(objeto, id, p.nombre, v) };
          if (p.tipo === "multiple") return <Dato key={p.id} {...comunes} multiple opciones={elegibles(p, valor)} />;
          if (p.tipo === "seleccion" || p.tipo === "si_no") return <Dato key={p.id} {...comunes} opciones={{ ...SIN_DEFINIR, ...(p.tipo === "si_no" ? SI_NO : elegibles(p, valor)) }} />;
          return <Dato key={p.id} {...comunes} tipo={p.tipo === "moneda" ? "numero" : p.tipo === "numero" ? "decimal" : p.tipo} />;
        })}
      </div>
      {nota && suyas.some((p) => p.nombre === nota.de && esDelSistema(p)) && nota.texto}
    </section>
  ));
}

const CAMPO = "propiedades.";
type Ajustes = { opciones?: Record<string, string>; valor?: string; ayuda?: ReactNode; ejemplo?: string; /** Aunque sea obligatoria, acá no hace falta escribirla. */ opcional?: boolean };

/** Los mismos datos, en un formulario de carga. Primero lo que siempre es obligatorio. `elegidos` son los datos de los que depende qué se exige. */
export function Campos({ objeto, sin = [], elegidos = {}, ajustes = {}, foco }: {
  objeto: Objeto; sin?: string[]; elegidos?: Record<string, string | null>; ajustes?: Record<string, Ajustes>; foco?: string;
}) {
  const { sistema, propias } = useDefiniciones(objeto);
  const lista = useId();
  const visibles = porGrupo(enFicha(sistema, propias)).flatMap(([, suyas]) => suyas).filter((p) => !esDelSistema(p) || ((p.siempre || p.exigible) && !sin.includes(p.nombre)));
  const primero = (p: (typeof visibles)[number]) => Number(!(esDelSistema(p) && p.siempre));
  return (
    <div className="campos">
      {visibles.sort((a, b) => primero(a) - primero(b)).map((p) => {
        if (!esDelSistema(p)) return <CampoPropio key={p.id} p={p} />;
        const a = ajustes[p.nombre] ?? {};
        const exige = seExige(p, elegidos);
        const opciones = a.opciones ?? p.opciones;
        const comunes = { name: p.nombre, required: exige && !a.opcional, defaultValue: a.valor ?? "", autoFocus: foco === p.nombre };
        const tipo = TIPO_DATO[p.tipo];
        return (
          <label key={p.id} className={p.ancha || tipo === "largo" ? "ancha" : undefined}>{conSigno(p)}{exige && " *"}
            {opciones ? <select {...comunes}><option value="" disabled={p.siempre}>{p.siempre ? "Elegir" : "Sin definir"}</option>{Object.entries(opciones).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
              : tipo === "largo" ? <textarea {...comunes} rows={3} maxLength={p.max} placeholder={a.ejemplo} />
                : <input {...comunes} list={p.sugerencias && lista} type={tipo === "fecha" ? "date" : tipo === "tel" || tipo === "email" ? tipo : "text"} inputMode={tipo === "numero" || p.nombre === "dni" || p.nombre === "cuit" ? "numeric" : undefined} maxLength={p.max} placeholder={a.ejemplo ?? (p.sugerencias && "Elegí o escribí")} />}
            {p.sugerencias && <datalist id={lista}>{p.sugerencias.map((s) => <option key={s} value={s} />)}</datalist>}
            {a.ayuda && <small>{a.ayuda}</small>}
          </label>
        );
      })}
    </div>
  );
}

function CampoPropio({ p }: { p: Propiedad }) {
  const comunes = { name: CAMPO + p.nombre, required: p.obligatoria };
  const titulo = conSigno(p) + (p.obligatoria ? " *" : "");
  if (p.tipo === "multiple") {
    return (
      <fieldset className="varias ancha">
        <legend>{titulo}</legend>
        {Object.entries(elegibles(p)).map(([v, n]) => <label key={v} className="tilde"><input type="checkbox" name={comunes.name} value={v} />{n}</label>)}
      </fieldset>
    );
  }
  return (
    <label className={p.tipo === "largo" ? "ancha" : undefined}>{titulo}
      {p.tipo === "seleccion" || p.tipo === "si_no" ? (
        <select {...comunes} defaultValue=""><option value="">Sin definir</option>{Object.entries(p.tipo === "si_no" ? SI_NO : elegibles(p)).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
      ) : p.tipo === "largo" ? <textarea {...comunes} rows={3} maxLength={4000} />
        : <input {...comunes} type={p.tipo === "fecha" ? "date" : "text"} inputMode={p.tipo === "moneda" ? "numeric" : p.tipo === "numero" ? "decimal" : undefined} maxLength={p.tipo === "fecha" ? undefined : 300} />}
    </label>
  );
}

/** Lo que se cargó en `Campos`, listo para mandar. */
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
