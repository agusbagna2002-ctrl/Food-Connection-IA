"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { archivar, ordenar } from "@/app/acciones";
import type { Objeto } from "@/src/cambios";
import { etiquetaDe } from "@/src/cambio-legible";
import { DEL_SISTEMA, NOMBRE_OBJETO, porGrupo, TIPOS_PROPIEDAD, type Propiedad } from "@/src/propiedades";
import { usePanel } from "./panel";

export function ListaPropiedades({ objeto, lista }: { objeto: Objeto; lista: Propiedad[] }) {
  const { abrir, avisar, hacer } = usePanel();
  const [guardando, guardar] = useTransition();
  const [visibles, adelantar] = useOptimistic(lista, (_, nueva: Propiedad[]) => nueva);
  const activas = visibles.filter((p) => !p.archivada);
  const archivadas = visibles.filter((p) => p.archivada);

  /** Cambia el lugar con la vecina del mismo grupo. */
  const mover = (p: Propiedad, vecina: Propiedad) => {
    const nueva = visibles.map((x) => (x.id === p.id ? vecina : x.id === vecina.id ? p : x));
    guardar(async () => { adelantar(nueva); await hacer(() => ordenar(objeto, nueva.map((x) => x.id))); });
  };
  const poner = async (p: Propiedad, archivada: boolean) => {
    if (!(await hacer(() => archivar(p.id, archivada)))) return;
    avisar({ texto: archivada ? `"${p.etiqueta}" quedó archivada. Lo cargado se conserva.` : `"${p.etiqueta}" volvió a las fichas.`, deshacer: () => { avisar({ texto: "Listo." }); void hacer(() => archivar(p.id, !archivada)); } });
  };

  return (
    <div className="pantalla">
      <div className="titulo">
        <div><h1>Propiedades</h1><p className="tenue">Los datos que se cargan en cada ficha. Podés sumar los que necesites. La IA no los usa.</p></div>
        <button onClick={() => abrir({ nuevo: "propiedad", para: objeto })}>Nueva propiedad</button>
      </div>
      <nav className="solapas" aria-label="De qué son">
        {(Object.entries(NOMBRE_OBJETO) as [Objeto, string][]).map(([o, n]) => <Link key={o} href={`/propiedades?de=${o}`} aria-current={o === objeto ? "page" : undefined}>{n}</Link>)}
      </nav>
      {!activas.length && <p className="nada">Todavía no creaste propiedades de {NOMBRE_OBJETO[objeto].toLowerCase()}. Con <b>Nueva propiedad</b> sumás la primera.</p>}
      <div aria-busy={guardando}>
        {porGrupo(activas).map(([grupo, suyas]) => (
          <section key={grupo} className="rubro propiedades" aria-label={grupo}>
            <header><h2>{grupo} <span>{suyas.length}</span></h2></header>
            <ul>
              {suyas.map((p, i) => (
                <li key={p.id} className="abre" onClick={() => abrir({ propiedad: p.id, de: objeto })}>
                  <div>
                    <button className="nombre" onClick={(e) => { e.stopPropagation(); abrir({ propiedad: p.id, de: objeto }); }}>{p.etiqueta}</button>
                    <p className="incluye">{p.nombre}</p>
                  </div>
                  <p>{TIPOS_PROPIEDAD[p.tipo]}</p>
                  <p>{p.obligatoria && <em className="chip">Obligatoria</em>}</p>
                  <div className="acciones" onClick={(e) => e.stopPropagation()}>
                    <button className="cruz" aria-label={`Subir ${p.etiqueta}`} title="Subir" disabled={!i} onClick={() => mover(p, suyas[i - 1]!)}>↑</button>
                    <button className="cruz" aria-label={`Bajar ${p.etiqueta}`} title="Bajar" disabled={i === suyas.length - 1} onClick={() => mover(p, suyas[i + 1]!)}>↓</button>
                    <button className="enlace" onClick={() => void poner(p, true)}>Archivar</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {archivadas.length > 0 && (
        <section className="rubro propiedades" aria-label="Archivadas">
          <header><h2>Archivadas <span>{archivadas.length}</span></h2></header>
          <ul>{archivadas.map((p) => (
            <li key={p.id}>
              <div><b className="tenue">{p.etiqueta}</b><p className="incluye">{p.nombre}</p></div><p>{TIPOS_PROPIEDAD[p.tipo]}</p><p />
              <div className="acciones"><button className="enlace" onClick={() => void poner(p, false)}>Volver a usar</button></div>
            </li>
          ))}</ul>
        </section>
      )}
      <section className="rubro propiedades" aria-label="Del sistema">
        <header><h2>Del sistema <span>{DEL_SISTEMA[objeto].length}</span></h2><small className="tenue">Vienen con la app y no se cambian</small></header>
        <ul>{DEL_SISTEMA[objeto].map(([nombre, tipo, obligatoria]) => (
          <li key={nombre}><div>{etiquetaDe(nombre)}<p className="incluye">{nombre}</p></div><p>{tipo}</p><p>{obligatoria && <em className="chip">Obligatoria</em>}</p><span /></li>
        ))}</ul>
      </section>
    </div>
  );
}
