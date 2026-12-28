"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import { agregarPersona, entrar, guardarProducto, importar, preparar, type Aviso } from "@/app/acciones";

const ACCIONES = { entrar, preparar, agregarPersona, guardarProducto };

export function Formulario({ accion, boton, children }: { accion: keyof typeof ACCIONES; boton: string; children: ReactNode }) {
  const [aviso, enviar, enviando] = useActionState<Aviso, FormData>(ACCIONES[accion], undefined);
  return (
    <form
      className="formulario"
      // Con onSubmit los campos no se vacían cuando hay un error.
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => enviar(datos));
      }}
    >
      {children}
      {aviso?.error && <p className="aviso error" role="alert">{aviso.error}</p>}
      {aviso?.ok && <p className="aviso ok" role="status">{aviso.ok}</p>}
      <button disabled={enviando}>{enviando ? "Guardando..." : boton}</button>
    </form>
  );
}

export function Campo({ etiqueta, ayuda, ...input }: { etiqueta: string; ayuda?: string } & React.ComponentProps<"input">) {
  return <label>{etiqueta}<input {...input} />{ayuda && <small>{ayuda}</small>}</label>;
}

export function Importar() {
  const [estado, enviar, enviando] = useActionState(importar, undefined);
  const r = estado?.resultado;
  return (
    <form action={enviar} className="formulario">
      <label>Archivo CSV<input type="file" name="archivo" accept=".csv,.txt" required /></label>
      {estado?.error && <p className="aviso error" role="alert">{estado.error}</p>}
      {r && (
        <div className="aviso ok" role="status">
          <p>{r.nuevos} nuevos, {r.completados} que ya estaban y {r.salteados.length} salteados.</p>
          {r.salteados.length > 0 && <ul>{r.salteados.slice(0, 50).map((s) => <li key={s.fila}>Fila {s.fila}: {s.motivo}</li>)}</ul>}
        </div>
      )}
      <button disabled={enviando}>{enviando ? "Importando..." : "Importar"}</button>
    </form>
  );
}
