"use client";

import { useState } from "react";
import { agregarPropiedad, cambiarPropiedad } from "@/app/acciones";
import { OBJETOS, type Objeto } from "@/src/cambios";
import { conOpciones, NOMBRE_OBJETO, nombreInterno, TIPOS_PROPIEDAD, type Propiedad, type TipoPropiedad } from "@/src/propiedades";
import { usePanel } from "./panel";
import { Espera, useTraer } from "./panel-lateral";

type Opcion = { clave: number; valor?: string; etiqueta: string; archivada?: boolean };
const objetoDe = (o: string | null): Objeto => (o && Object.hasOwn(OBJETOS, o) ? (o as Objeto) : "cliente");

export function FichaPropiedad({ id, de }: { id: string; de: string | null }) {
  const objeto = objetoDe(de);
  const { datos, falta } = useTraer<Propiedad[]>(`/api/panel/propiedades/${objeto}`);
  if (!datos) return <Espera falta={falta} />;
  const p = datos.find((x) => x.id === id);
  return p ? <Formulario objeto={objeto} todas={datos} p={p} /> : <Espera falta="no-existe" />;
}

export function NuevaPropiedad({ para }: { para: string | null }) {
  const objeto = objetoDe(para);
  const { datos, falta } = useTraer<Propiedad[]>(`/api/panel/propiedades/${objeto}`);
  return datos ? <Formulario objeto={objeto} todas={datos} /> : <Espera falta={falta} />;
}

function Formulario({ objeto, todas, p }: { objeto: Objeto; todas: Propiedad[]; p?: Propiedad }) {
  const { avisar, cerrar, hacer } = usePanel();
  const [guardando, setGuardando] = useState(false);
  const [etiqueta, setEtiqueta] = useState(p?.etiqueta ?? "");
  const [nombre, setNombre] = useState<string>();
  const [tipo, setTipo] = useState<TipoPropiedad>(p?.tipo ?? "texto");
  const [opciones, setOpciones] = useState<Opcion[]>(() => (p?.opciones.length ? p.opciones.map((o, clave) => ({ clave, ...o })) : [{ clave: 0, etiqueta: "" }]));
  const cambiar = (clave: number, c: Partial<Opcion>) => setOpciones(opciones.map((o) => (o.clave === clave ? { ...o, ...c } : o)));
  const agregar = () => setOpciones([...opciones, { clave: Math.max(-1, ...opciones.map((o) => o.clave)) + 1, etiqueta: "" }]);
  const grupos = [...new Set(todas.map((x) => x.grupo))];

  return (
    <>
      <header>
        <p className="tenue">{NOMBRE_OBJETO[objeto]}</p>
        <h2>{p ? p.etiqueta : "Nueva propiedad"}</h2>
        <p className="tenue">* Obligatorio</p>
      </header>
      <form
        className="formulario"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const datos = {
            etiqueta, grupo: String(f.get("grupo")), obligatoria: f.has("obligatoria"),
            opciones: conOpciones(tipo) ? opciones.filter((o) => o.valor || o.etiqueta.trim()).map(({ clave: _, ...o }) => o) : [],
          };
          setGuardando(true);
          const r = await hacer<object>(() => (p ? cambiarPropiedad(p.id, datos) : agregarPropiedad({ ...datos, objeto, tipo, nombre: nombre ?? nombreInterno(etiqueta) })));
          setGuardando(false);
          if (!r) return;
          avisar({ texto: p ? "Propiedad guardada." : `Propiedad creada. Ya aparece en las fichas de ${NOMBRE_OBJETO[objeto].toLowerCase()}.` });
          cerrar();
        }}
      >
        <label>Nombre *<input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} maxLength={80} required autoFocus={!p} /></label>
        <label>Nombre interno *
          <input value={p ? p.nombre : nombre ?? nombreInterno(etiqueta)} disabled={Boolean(p)} required maxLength={50} pattern="[a-z][a-z0-9_]*" onChange={(e) => setNombre(e.target.value)} />
          <small>{p ? "No se puede cambiar" : "Se usa en las descargas. Después no se puede cambiar"}</small>
        </label>
        <div className="fila">
          <label>Tipo *
            <select value={tipo} disabled={Boolean(p)} onChange={(e) => setTipo(e.target.value as TipoPropiedad)}>{Object.entries(TIPOS_PROPIEDAD).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
            <small>{p ? "No se puede cambiar" : "Después no se puede cambiar"}</small>
          </label>
          <label>Grupo<input name="grupo" list="grupos" defaultValue={p?.grupo ?? ""} maxLength={60} placeholder="Otros datos" /><small>El título bajo el que aparece</small></label>
          <datalist id="grupos">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
        </div>
        {conOpciones(tipo) && (
          <fieldset className="opciones-propiedad">
            <legend>Opciones *</legend>
            {opciones.map((o, i) => (
              <div key={o.clave}>
                <input
                  aria-label={`Opción ${i + 1}`} value={o.etiqueta} maxLength={80} disabled={o.archivada} onChange={(e) => cambiar(o.clave, { etiqueta: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (o.etiqueta.trim()) agregar(); } }} autoFocus={i > 0 && !o.valor}
                />
                {o.valor
                  ? <button type="button" className="enlace" onClick={() => cambiar(o.clave, { archivada: !o.archivada })}>{o.archivada ? "Volver a usar" : "Archivar"}</button>
                  : <button type="button" className="cruz" aria-label={`Quitar la opción ${i + 1}`} onClick={() => setOpciones(opciones.filter((x) => x.clave !== o.clave))}>×</button>}
              </div>
            ))}
            <button type="button" className="enlace" onClick={agregar}>Agregar opción</button>
          </fieldset>
        )}
        <label className="tilde"><input type="checkbox" name="obligatoria" defaultChecked={p?.obligatoria} />Obligatoria al cargar a mano</label>
        <p className="tenue">Lo que entra por WhatsApp, la web o una planilla se guarda igual, aunque este dato falte.</p>
        <button disabled={guardando} aria-busy={guardando}>{p ? "Guardar cambios" : "Crear propiedad"}</button>
      </form>
    </>
  );
}
