"use client";

import { useState } from "react";
import { agregarPropiedad, cambiarDelSistema, cambiarPropiedad } from "@/app/acciones";
import { OBJETOS, type Objeto } from "@/src/cambios";
import { conOpciones, enFicha, NOMBRE_OBJETO, nombreInterno, TIPOS_PROPIEDAD, type Propiedad, type TipoPropiedad } from "@/src/propiedades";
import type { DelSistema } from "@/src/sistema";
import { useDefiniciones } from "./definiciones";
import { usePanel } from "./panel";
import { Espera } from "./panel-lateral";

type Opcion = { clave: number; valor?: string; etiqueta: string; archivada?: boolean };
const objetoDe = (o: string | null): Objeto => (o && Object.hasOwn(OBJETOS, o) ? (o as Objeto) : "cliente");

export function FichaPropiedad({ id, de }: { id: string; de: string | null }) {
  const objeto = objetoDe(de);
  const { sistema, propias } = useDefiniciones(objeto);
  const deLaApp = sistema.find((x) => x.id === id);
  if (deLaApp) return <DeLaApp key={JSON.stringify(deLaApp)} objeto={objeto} p={deLaApp} />;
  const p = propias.find((x) => x.id === id);
  return p ? <Formulario objeto={objeto} p={p} /> : <Espera falta="no-existe" />;
}

export const NuevaPropiedad = ({ para }: { para: string | null }) => <Formulario objeto={objetoDe(para)} />;

function Grupo({ objeto, actual }: { objeto: Objeto; actual?: string }) {
  const { sistema, propias } = useDefiniciones(objeto);
  const grupos = [...new Set(enFicha(sistema, propias).map((x) => x.grupo))];
  return (
    <label>Grupo<input name="grupo" list="grupos" defaultValue={actual ?? ""} maxLength={60} placeholder="Otros datos" /><small>El título bajo el que aparece</small>
      <datalist id="grupos">{grupos.map((g) => <option key={g} value={g} />)}</datalist>
    </label>
  );
}

const SIN_AVISO = "Lo que entra por WhatsApp, la web o una planilla se guarda igual, aunque este dato falte.";

/** Una propiedad que viene con la app: cambia cómo se ve, nunca lo que guarda. */
function DeLaApp({ objeto, p }: { objeto: Objeto; p: DelSistema }) {
  const { avisar, cerrar, hacer } = usePanel();
  const [guardando, setGuardando] = useState(false);
  const [opciones, setOpciones] = useState<Opcion[]>(() =>
    p.sugerencias ? p.sugerencias.map((etiqueta, clave) => ({ clave, etiqueta })) : Object.entries(p.opciones ?? {}).map(([valor, etiqueta], clave) => ({ clave, valor, etiqueta })));
  const edita = Boolean(p.renombrables || p.sugerencias);
  const guardar = async (datos: object | null) => {
    setGuardando(true);
    const r = await hacer(() => cambiarDelSistema(objeto, p.id, datos));
    setGuardando(false);
    if (!r) return;
    avisar({ texto: datos ? "Propiedad guardada." : "Quedó como venía con la app." });
    cerrar();
  };
  return (
    <>
      <header>
        <p className="tenue">{NOMBRE_OBJETO[objeto]}, viene con la app</p>
        <h2>{p.etiqueta}</h2>
        <p className="tenue">Cambia cómo se ve en el panel. Lo que ya está cargado no se toca, y la IA sigue igual.</p>
      </header>
      <form
        className="formulario"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void guardar({
            etiqueta: String(f.get("etiqueta")), grupo: String(f.get("grupo") ?? ""), obligatoria: f.has("obligatoria"),
            opciones: edita ? opciones.filter((o) => o.valor || o.etiqueta.trim()).map(({ valor, etiqueta }) => ({ valor, etiqueta })) : [],
          });
        }}
      >
        <label>Nombre *<input name="etiqueta" defaultValue={p.etiqueta} maxLength={80} required /></label>
        <div className="fila">
          <label>Nombre interno<input value={p.nombre} disabled /><small>No se puede cambiar</small></label>
          <label>Tipo<input value={p.tipo} disabled /><small>No se puede cambiar</small></label>
        </div>
        {p.grupo && <Grupo objeto={objeto} actual={p.grupo} />}
        {opciones.length > 0 && (
          <fieldset className="opciones-propiedad">
            <legend>{p.sugerencias ? "Sugerencias" : "Opciones"}</legend>
            {opciones.map((o, i) => (
              <div key={o.clave}>
                <input
                  aria-label={`${p.sugerencias ? "Sugerencia" : "Opción"} ${i + 1}`} value={o.etiqueta} maxLength={80} required={Boolean(o.valor)} disabled={!edita}
                  onChange={(e) => setOpciones(opciones.map((x) => (x.clave === o.clave ? { ...x, etiqueta: e.target.value } : x)))}
                />
                {p.sugerencias && <button type="button" className="cruz" aria-label={`Quitar la sugerencia ${i + 1}`} onClick={() => setOpciones(opciones.filter((x) => x.clave !== o.clave))}>×</button>}
              </div>
            ))}
            {p.sugerencias && <button type="button" className="enlace" onClick={() => setOpciones([...opciones, { clave: Math.max(-1, ...opciones.map((o) => o.clave)) + 1, etiqueta: "" }])}>Agregar sugerencia</button>}
            <small className="tenue">{p.sugerencias ? "Al cargar también se puede escribir otra. Lo que la app anota sola no cambia." : edita ? "Se pueden renombrar, pero no agregar ni quitar: la app las necesita." : "No se cambian: de ellas dependen los pagos o los mensajes de la IA."}</small>
          </fieldset>
        )}
        {p.exigible && (
          <>
            <label className="tilde"><input type="checkbox" name="obligatoria" defaultChecked={p.obligatoria} />Obligatoria al cargar a mano</label>
            <p className="tenue">{p.soloSi && `Se pide solo si ${p.soloSi[0] === "tipo" ? "es una empresa" : "es con envío"}. `}{SIN_AVISO}</p>
          </>
        )}
        {p.siempre && <p className="tenue">Siempre es obligatoria: la app la necesita para guardar.</p>}
        <button disabled={guardando} aria-busy={guardando}>Guardar cambios</button>
        <button type="button" className="enlace" disabled={guardando} onClick={() => void guardar(null)}>Volver a como venía</button>
      </form>
    </>
  );
}

function Formulario({ objeto, p }: { objeto: Objeto; p?: Propiedad }) {
  const { avisar, cerrar, hacer } = usePanel();
  const [guardando, setGuardando] = useState(false);
  const [etiqueta, setEtiqueta] = useState(p?.etiqueta ?? "");
  const [nombre, setNombre] = useState<string>();
  const [tipo, setTipo] = useState<TipoPropiedad>(p?.tipo ?? "texto");
  const [opciones, setOpciones] = useState<Opcion[]>(() => (p?.opciones.length ? p.opciones.map((o, clave) => ({ clave, ...o })) : [{ clave: 0, etiqueta: "" }]));
  const cambiar = (clave: number, c: Partial<Opcion>) => setOpciones(opciones.map((o) => (o.clave === clave ? { ...o, ...c } : o)));
  const agregar = () => setOpciones([...opciones, { clave: Math.max(-1, ...opciones.map((o) => o.clave)) + 1, etiqueta: "" }]);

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
          <Grupo objeto={objeto} actual={p?.grupo} />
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
        <p className="tenue">{SIN_AVISO}</p>
        <button disabled={guardando} aria-busy={guardando}>{p ? "Guardar cambios" : "Crear propiedad"}</button>
      </form>
    </>
  );
}
