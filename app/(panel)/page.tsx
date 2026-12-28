import Link from "next/link";
import { MoverEstado } from "@/componentes/formularios";
import { dia, entregaLegible, ORIGENES, pesos } from "@/componentes/formato";
import { ETIQUETAS, NOMBRES, type Categoria, type Responsable } from "@/src/derivacion";
import { ESTADOS, tablero, type Estado } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export default async function Tablero({ searchParams }: { searchParams: Promise<{ de?: string }> }) {
  await exigirUsuario();
  const { de } = await searchParams;
  const quien = de && Object.hasOwn(NOMBRES, de) ? (de as Responsable) : undefined;
  const consultas = await tablero(base(), quien);
  return (
    <>
      <div className="titulo">
        <h1>Pedidos y consultas</h1>
        <div className="filtros">
          <Link href="/" aria-current={quien ? undefined : "true"}>Todos</Link>
          {Object.entries(NOMBRES).map(([clave, nombre]) => (
            <Link key={clave} href={`/?de=${clave}`} aria-current={quien === clave ? "true" : undefined}>{nombre}</Link>
          ))}
        </div>
      </div>
      <div className="tablero">
        {(Object.entries(ESTADOS) as [Estado, string][]).map(([estado, nombre]) => {
          const tarjetas = consultas.filter((c) => c.estado === estado);
          return (
            <section key={estado} className={estado} aria-label={nombre}>
              <h2>{nombre} <span>{tarjetas.length}</span></h2>
              {tarjetas.map((c) => (
                <article key={c.id}>
                  <Link href={`/consultas/${c.id}`}><strong>{c.contacto}</strong></Link>
                  <p className="tenue">{ETIQUETAS[c.categoria as Categoria] ?? c.categoria} · {ORIGENES[c.origen]}</p>
                  <p className="resumen">{c.resumen}</p>
                  <p>{c.total != null && <b>{pesos(c.total)}</b>}{c.fecha_evento && <span>Para el {dia(c.fecha_evento)}</span>}</p>
                  {entregaLegible(c) && <p>{entregaLegible(c)}</p>}
                  <footer><span className="tenue">{NOMBRES[c.responsable as Responsable] ?? c.responsable}</span><MoverEstado id={c.id} estado={c.estado} opciones={ESTADOS} /></footer>
                </article>
              ))}
              {!tarjetas.length && <p className="tenue vacio">Nada por ahora</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
