"use client";

import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import type { Respuesta } from "@/app/acciones";
import { usePanel } from "./panel";

type Props = {
  etiqueta: string; valor: string | number | null; guardar(valor: string): Promise<Respuesta>;
  tipo?: "texto" | "largo" | "fecha" | "numero" | "tel" | "email"; opciones?: Record<string, string>; vacio?: string;
  obligatorio?: boolean; sugerencias?: string[];
};

/** Un dato que se edita ahí mismo. Se guarda al salir del campo o con Enter; Escape lo deja como estaba. */
export function Dato({ etiqueta, valor, guardar, tipo = "texto", opciones, vacio = "Agregar", obligatorio, sugerencias }: Props) {
  const { hacer } = usePanel();
  const escrito = typeof valor === "number" ? valor.toLocaleString("es-AR") : valor ?? "";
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
    ref: campo, defaultValue: escrito, "aria-invalid": estado === "error" || undefined,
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
    <label className={`dato ${tipo}`}>
      <span>{etiqueta}{obligatorio && " *"}{estado === "guardando" && <i>Guardando...</i>}{estado === "listo" && <i>Guardado</i>}</span>
      {opciones ? (
        <select {...comunes} onChange={() => void salir()}>{Object.entries(opciones).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
      ) : tipo === "largo" ? (
        <textarea {...comunes} rows={3} placeholder={vacio} />
      ) : (
        <input
          {...comunes} list={sugerencias && lista} placeholder={vacio} inputMode={tipo === "numero" ? "numeric" : undefined}
          type={tipo === "fecha" ? "date" : tipo === "tel" || tipo === "email" ? tipo : "text"}
        />
      )}
      {sugerencias && <datalist id={lista}>{sugerencias.map((s) => <option key={s} value={s} />)}</datalist>}
    </label>
  );
}
