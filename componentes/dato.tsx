"use client";

import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import type { Respuesta } from "@/app/acciones";
import { usePanel } from "./panel";

type Props = {
  etiqueta: string; valor: string | number | null; guardar(valor: string): Promise<Respuesta>;
  tipo?: "texto" | "largo" | "fecha" | "numero" | "decimal" | "tel" | "email"; opciones?: Record<string, string>; vacio?: string;
  obligatorio?: boolean; sugerencias?: readonly string[];
  /** Se puede elegir más de una de las opciones. El valor las lleva separadas por comas. */
  multiple?: boolean;
  /** Ocupa todo el renglón. */
  ancho?: boolean;
};

/** Un dato que se edita ahí mismo. Se guarda al salir del campo o con Enter; Escape lo deja como estaba. */
export function Dato(p: Props) {
  return p.multiple ? <DatoMultiple {...p} /> : <DatoSimple {...p} />;
}

function DatoSimple({ etiqueta, valor, guardar, tipo = "texto", opciones, vacio: siVacio = "Agregar", obligatorio, sugerencias, ancho }: Props) {
  const { hacer, puede } = usePanel();
  const escrito = typeof valor === "number" ? valor.toLocaleString("es-AR") : valor ?? "";
  const vacio = puede("cargar") ? siVacio : "Sin cargar";
  const guardado = useRef(escrito);
  const campo = useRef<HTMLInputElement & HTMLTextAreaElement & HTMLSelectElement>(null);
  const lista = useId();
  const [estado, setEstado] = useState<"guardando" | "listo" | "error">();

  // Si el dato cambió en el servidor, se muestra el nuevo, salvo que alguien lo esté escribiendo.
  useEffect(() => {
    guardado.current = escrito;
    if (campo.current && document.activeElement !== campo.current && estado !== "error") campo.current.value = escrito;
  }, [escrito]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salir() {
    const nuevo = campo.current!.value.trim();
    if (nuevo === guardado.current) return setEstado(undefined);
    setEstado("guardando");
    const r = await hacer(() => guardar(nuevo));
    if (r) guardado.current = nuevo;
    setEstado(r ? "listo" : "error");
  }

  const comunes = {
    ref: campo, defaultValue: escrito, disabled: !puede("cargar"), "aria-invalid": estado === "error" || undefined,
    onBlur: (_: FocusEvent) => void salir(),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        campo.current!.value = guardado.current;
        campo.current!.blur();
      } else if (e.key === "Enter" && tipo !== "largo") {
        e.preventDefault();
        campo.current!.blur();
      }
    },
  };
  return (
    <label className={`dato ${tipo}${ancho ? " ancha" : ""}`}>
      <span>{etiqueta}{obligatorio && " *"}{estado === "guardando" && <i>Guardando...</i>}{estado === "listo" && <i>Guardado</i>}</span>
      {opciones ? (
        <select {...comunes} onChange={() => void salir()}>{Object.entries(opciones).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
      ) : tipo === "largo" ? (
        <textarea {...comunes} rows={3} placeholder={vacio} />
      ) : (
        <input
          {...comunes} list={sugerencias && lista} placeholder={vacio} inputMode={tipo === "numero" ? "numeric" : tipo === "decimal" ? "decimal" : undefined}
          type={tipo === "fecha" ? "date" : tipo === "tel" || tipo === "email" ? tipo : "text"}
        />
      )}
      {sugerencias && <datalist id={lista}>{sugerencias.map((s) => <option key={s} value={s} />)}</datalist>}
    </label>
  );
}

/** Cada opción se guarda al tocarla. Si el servidor no la acepta, vuelve a como estaba. */
function DatoMultiple({ etiqueta, valor, guardar, opciones = {}, obligatorio }: Props) {
  const { hacer, puede } = usePanel();
  const escrito = String(valor ?? "");
  const [elegidas, setElegidas] = useState(() => escrito.split(",").filter(Boolean));
  const [estado, setEstado] = useState<"guardando" | "listo" | "error">();
  const enCurso = useRef(0);

  useEffect(() => { if (!enCurso.current) setElegidas(escrito.split(",").filter(Boolean)); }, [escrito]);

  async function tocar(opcion: string) {
    const nuevas = Object.keys(opciones).filter((o) => (o === opcion ? !elegidas.includes(o) : elegidas.includes(o)));
    setElegidas(nuevas);
    setEstado("guardando");
    enCurso.current++;
    const r = await hacer(() => guardar(nuevas.join(",")));
    enCurso.current--;
    if (!r && !enCurso.current) setElegidas(escrito.split(",").filter(Boolean));
    setEstado(r ? "listo" : "error");
  }

  return (
    <div className="dato multiple" role="group" aria-label={etiqueta}>
      <span>{etiqueta}{obligatorio && " *"}{estado === "guardando" && <i>Guardando...</i>}{estado === "listo" && <i>Guardado</i>}</span>
      <div className="fichas">
        {Object.entries(opciones).map(([v, n]) => <button key={v} type="button" disabled={!puede("cargar")} aria-pressed={elegidas.includes(v)} onClick={() => void tocar(v)}>{n}</button>)}
      </div>
    </div>
  );
}
