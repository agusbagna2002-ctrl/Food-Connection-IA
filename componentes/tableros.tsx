"use client";

import { useTransition, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { NOMBRES, tiposDePedido } from "@/src/derivacion";
import { FILTROS, PERIODOS, TRAMOS, type Cifra, type ClavePeriodo, type Periodo } from "@/src/metricas";
import { useTextos } from "./definiciones";
import { legible, ORIGENES } from "./formato";
import { usePanel } from "./panel";

/** Lo que la pantalla necesita de una cifra. La lista se pide recién al tocarla. */
export type Resumen = Pick<Cifra, "clave" | "nombre" | "valor" | "formato">;

/** Un número que se toca: abre los pedidos que lo forman. */
export function Numero({ de, className, children }: { de: Resumen; className?: string; children?: ReactNode }) {
  const { abrir } = usePanel();
  const texto = legible(de.valor, de.formato);
  return (
    <button className={`numero${className ? ` ${className}` : ""}`} aria-label={`${de.nombre}: ${texto}. Ver los pedidos`} onClick={() => abrir({ lista: de.clave })}>
      {children ?? texto}
    </button>
  );
}

function useDireccion() {
  const router = useRouter();
  const actual = useSearchParams();
  const [cargando, cargar] = useTransition();
  const ir = (cambios: Record<string, string>) => {
    const q = new URLSearchParams(window.location.search);
    for (const [c, v] of Object.entries(cambios)) v ? q.set(c, v) : q.delete(c);
    cargar(() => router.replace(`?${q}`, { scroll: false }));
  };
  return { actual, cargando, ir };
}

/** Los filtros quedan en la dirección: se puede guardar o compartir. */
export function FiltrosTablero({ periodo }: { periodo?: Periodo & { clave: ClavePeriodo } }) {
  const { actual, cargando, ir } = useDireccion();
  const textos = useTextos("pedido");
  const opciones = {
    categoria: ["Todos los tipos de pedido", tiposDePedido(actual.get("categoria") ?? undefined, textos.opciones("categoria"))],
    origen: ["Todas las entradas", { whatsapp: ORIGENES.whatsapp!, catalogo: ORIGENES.catalogo!, formulario: ORIGENES.formulario!, manual: ORIGENES.manual! }],
    responsable: ["Todos los responsables", NOMBRES],
    tipo: ["Particulares y empresas", textos.opciones("tipo")],
  } as const satisfies Record<(typeof FILTROS)[number], readonly [string, Record<string, string>]>;
  return (
    <div className="herramientas" aria-busy={cargando}>
      {periodo && (
        <div className="fechas">
          <select aria-label="Período" value={periodo.clave} onChange={(e) => ir(e.target.value === "otro" ? { periodo: "otro", desde: periodo.desde, hasta: periodo.hasta } : { periodo: e.target.value, desde: "", hasta: "" })}>
            {Object.entries(PERIODOS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
          {periodo.clave === "otro" && (["desde", "hasta"] as const).map((c) => (
            <input key={c + periodo[c]} type="date" aria-label={c === "desde" ? "Desde" : "Hasta"} defaultValue={periodo[c]} onBlur={(e) => { if (e.target.value && e.target.value !== periodo[c]) ir({ [c]: e.target.value }); }} />
          ))}
        </div>
      )}
      {FILTROS.map((f) => (
        <select key={f} aria-label={opciones[f][0]} value={actual.get(f) ?? ""} onChange={(e) => ir({ [f]: e.target.value })}>
          <option value="">{opciones[f][0]}</option>
          {Object.entries(opciones[f][1]).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
      ))}
      {FILTROS.some((f) => actual.get(f)) && <button className="enlace" onClick={() => ir(Object.fromEntries(FILTROS.map((f) => [f, ""])))}>Quitar filtros</button>}
    </div>
  );
}

export function ElegirDias({ dias }: { dias: string }) {
  const { cargando, ir } = useDireccion();
  return (
    <div className="segmentos" role="group" aria-label="Qué días mostrar" aria-busy={cargando}>
      {Object.entries(TRAMOS).map(([v, n]) => <button key={v} aria-pressed={v === dias} onClick={() => ir({ dias: v })}>{n}</button>)}
    </div>
  );
}

const compacto = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M` : n >= 1000 ? `$${Math.round(n / 1000).toLocaleString("es-AR")} mil` : `$${n.toLocaleString("es-AR")}`);
/** Un tope redondo para el eje, un poco más alto que el mayor valor. */
const redondo = (n: number) => { const base = 10 ** Math.floor(Math.log10(n)); return [1, 2, 4, 5, 10].find((x) => x * base >= n)! * base; };

export type Columna = Resumen & { eje: string; pedidos: number };
export function Evolucion({ columnas }: { columnas: Columna[] }) {
  const { abrir } = usePanel();
  const tope = redondo(Math.max(...columnas.map((c) => c.valor ?? 0), 1));
  const cada = Math.ceil(columnas.length / 8);
  return (
    <>
      <div className="evolucion">
        <div className="eje" aria-hidden="true">{[tope, tope / 2, 0].map((v) => <span key={v}>{compacto(v)}</span>)}</div>
        <div className="columnas">
          {columnas.map((c, i) => (
            <button key={c.clave} className={i > columnas.length / 2 ? "derecha" : undefined} aria-label={`${c.nombre}: ${legible(c.valor, "pesos")}, ${c.pedidos} pedidos. Ver los pedidos`} onClick={() => abrir({ lista: c.clave })}>
              <i style={{ height: `${((c.valor ?? 0) / tope) * 100}%` }} />
              <span className="globo" aria-hidden="true"><b>{legible(c.valor, "pesos")}</b>{c.nombre} · {c.pedidos} {c.pedidos === 1 ? "pedido" : "pedidos"}</span>
            </button>
          ))}
        </div>
        <div className="dias" aria-hidden="true">{columnas.map((c, i) => <span key={c.clave}>{i % cada === 0 && c.eje}</span>)}</div>
      </div>
      <details className="como-tabla">
        <summary>Ver como tabla</summary>
        <table><thead><tr><th>Días</th><th className="cifra">Pedidos</th><th className="cifra">Vendido</th></tr></thead>
          <tbody>{columnas.map((c) => <tr key={c.clave}><td>{c.nombre}</td><td className="cifra">{c.pedidos}</td><td className="cifra"><Numero de={c} /></td></tr>)}</tbody></table>
      </details>
    </>
  );
}

export function AbrirPedido({ id, children }: { id: string; children: ReactNode }) {
  const { abrir } = usePanel();
  return <button className="fila-pedido" onClick={() => abrir({ pedido: id })}>{children}</button>;
}
