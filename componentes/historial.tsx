"use client";

import { useState } from "react";
import { leerCambio } from "@/src/cambio-legible";
import type { Cambio, Objeto } from "@/src/cambios";
import type { Propiedad } from "@/src/propiedades";
import { diaYHora } from "./formato";
import { usePanel } from "./panel";
import { useTraer } from "./panel-lateral";

const DESDE = { panel: "Panel", ia: "IA", web: "Web", planilla: "Planilla" };
const A_LA_VISTA = 5;
const LARGO = 120;

/** Lo que se guardó de una sola vez se muestra junto. */
function agrupar(cambios: Cambio[]): Cambio[][] {
  const grupos: Cambio[][] = [];
  for (const c of cambios) {
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo[0]!.creado === c.creado && ultimo[0]!.autor === c.autor) ultimo.push(c);
    else grupos.push([c]);
  }
  for (const g of grupos) g.sort((a, b) => Number(b.campo === "estado") - Number(a.campo === "estado")); // la etapa, primero
  return grupos;
}

export function Historial({ objeto, id }: { objeto: Objeto; id: string }) {
  const { datos, falta } = useTraer<Cambio[]>(`/api/panel/cambios/${objeto}/${encodeURIComponent(id)}`);
  const { datos: propiedades } = useTraer<Propiedad[]>(`/api/panel/propiedades/${objeto}`);
  const { reintentar } = usePanel();
  const [todos, setTodos] = useState(false);
  if (falta) return <p className="tenue" role="alert">No se pudo cargar el historial. <button className="enlace" onClick={reintentar}>Probar de nuevo</button></p>;
  if (!datos) return <div className="esqueleto" aria-label="Cargando"><i /></div>;
  if (!datos.length) return <p className="tenue">Todavía no hay cambios. Desde ahora, cada dato que se modifique queda anotado acá.</p>;
  const grupos = agrupar(datos);
  return (
    <>
      <ol className="historia cambios">
        {(todos ? grupos : grupos.slice(0, A_LA_VISTA)).map((g) => (
          <li key={g[0]!.id}>
            {g.map((c) => <Linea key={c.id} c={c} propiedades={propiedades} />)}
            <small>{[g[0]!.autor, DESDE[g[0]!.origen]].filter((t, i, a) => a.indexOf(t) === i).join(" · ")} · {diaYHora(g[0]!.creado)}</small>
          </li>
        ))}
      </ol>
      {grupos.length > A_LA_VISTA && (
        <button className="enlace" aria-expanded={todos} onClick={() => setTodos(!todos)}>{todos ? "Ver menos" : `Ver los ${grupos.length} cambios`}</button>
      )}
    </>
  );
}

function Linea({ c, propiedades }: { c: Cambio; propiedades?: Propiedad[] }) {
  if (c.campo === "alta") return <p>Se cargó en la app</p>;
  const { etiqueta, anterior, nuevo, lineas } = leerCambio(c, propiedades);
  if (lineas) return <div><b>{etiqueta}</b><ul>{lineas.map((l) => <li key={l}>{l}</li>)}</ul></div>;
  if ((anterior?.length ?? 0) > LARGO || (nuevo?.length ?? 0) > LARGO) {
    return (
      <details>
        <summary><b>{etiqueta}</b>: cambió el texto</summary>
        <p className="tenue">Antes</p><blockquote>{anterior ?? "Vacío"}</blockquote>
        <p className="tenue">Después</p><blockquote>{nuevo ?? "Vacío"}</blockquote>
      </details>
    );
  }
  return <p><b>{etiqueta}</b>: <span className="tenue">{anterior ?? "vacío"}</span> → {nuevo ?? "vacío"}</p>;
}
