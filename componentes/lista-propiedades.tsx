"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { archivar, ordenar } from "@/app/acciones";
import type { Objeto } from "@/src/cambios";
import { enFicha, esDelSistema, NOMBRE_OBJETO, porGrupo, TIPOS_PROPIEDAD, type Propiedad } from "@/src/propiedades";
import { useDefiniciones } from "./definiciones";
import { usePanel } from "./panel";

type Ubicada = ReturnType<typeof enFicha>[number];

export function ListaPropiedades({ objeto }: { objeto: Objeto }) {
  const { abrir, avisar, hacer } = usePanel();
  const [guardando, guardar] = useTransition();
  const { sistema, propias } = useDefiniciones(objeto);
  const [activas, adelantar] = useOptimistic(enFicha(sistema, propias), (_, nueva: Ubicada[]) => nueva);
  const archivadas = propias.filter((p) => p.archivada);
  const fijas = sistema.filter((p) => !p.grupo);

  /** Cambia el lugar con la vecina del mismo grupo. */
  const mover = (p: Ubicada, vecina: Ubicada) => {
    const nueva = activas.map((x) => (x.id === p.id ? vecina : x.id === vecina.id ? p : x));
    guardar(async () => { adelantar(nueva); await hacer(() => ordenar(objeto, [...nueva, ...archivadas].map((x) => x.id))); });
  };
  const poner = async (p: Propiedad, archivada: boolean) => {
    if (!(await hacer(() => archivar(p.id, archivada)))) return;
    avisar({ texto: archivada ? `"${p.etiqueta}" quedó archivada. Lo cargado se conserva.` : `"${p.etiqueta}" volvió a las fichas.`, deshacer: () => { avisar({ texto: "Listo." }); void hacer(() => archivar(p.id, !archivada)); } });
  };

  return (
    <>
      <div className="titulo">
        <div><h2>Propiedades</h2><p className="tenue">Los datos que se cargan en cada ficha. Podés sumar los que necesites y cambiar cómo se ven los que vienen con la app. A la IA no le cambia nada.</p></div>
        <button onClick={() => abrir({ nuevo: "propiedad", para: objeto })}>Nueva propiedad</button>
      </div>
      <nav className="segmentos" aria-label="De qué son">
        {(Object.entries(NOMBRE_OBJETO) as [Objeto, string][]).map(([o, n]) => <Link key={o} href={`/ajustes/propiedades?de=${o}`} aria-current={o === objeto ? "page" : undefined}>{n}</Link>)}
      </nav>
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
                  <p>{esDelSistema(p) ? p.tipo : TIPOS_PROPIEDAD[p.tipo]}</p>
                  <p>{p.obligatoria && <em className="chip">Obligatoria</em>}</p>
                  <div className="acciones" onClick={(e) => e.stopPropagation()}>
                    <button className="cruz" aria-label={`Subir ${p.etiqueta}`} title="Subir" disabled={!i} onClick={() => mover(p, suyas[i - 1]!)}>↑</button>
                    <button className="cruz" aria-label={`Bajar ${p.etiqueta}`} title="Bajar" disabled={i === suyas.length - 1} onClick={() => mover(p, suyas[i + 1]!)}>↓</button>
                    {esDelSistema(p) ? <small className="tenue">De la app</small> : <button className="enlace" onClick={() => void poner(p, true)}>Archivar</button>}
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
      <section className="rubro propiedades" aria-label="Con lugar fijo">
        <header><h2>Con lugar fijo <span>{fijas.length}</span></h2><small className="tenue">Las usa o las completa la app. Solo se les cambia el nombre</small></header>
        <ul>{fijas.map((p) => (
          <li key={p.id} className="abre" onClick={() => abrir({ propiedad: p.id, de: objeto })}>
            <div><button className="nombre" onClick={(e) => { e.stopPropagation(); abrir({ propiedad: p.id, de: objeto }); }}>{p.etiqueta}</button><p className="incluye">{p.nombre}</p></div>
            <p>{p.tipo}</p><p>{p.obligatoria && <em className="chip">Obligatoria</em>}</p><div className="acciones"><small className="tenue">De la app</small></div>
          </li>
        ))}</ul>
      </section>
    </>
  );
}
