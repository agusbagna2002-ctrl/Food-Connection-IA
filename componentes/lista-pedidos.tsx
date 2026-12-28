"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { ESTADOS } from "@/src/estados";
import { diferencia, type Cifra } from "@/src/metricas";
import { dia, legible, pesos } from "./formato";
import { usePanel } from "./panel";
import { Espera, useTraer } from "./panel-lateral";

/** Los pedidos que forman un número de los tableros. */
export function ListaPedidos({ clave }: { clave: string }) {
  const { abrir } = usePanel();
  const filtros = new URLSearchParams(useSearchParams());
  filtros.set("lista", clave);
  const tablero = usePathname().startsWith("/ventas") ? "ventas" : "operacion";
  const { datos: c, falta } = useTraer<Cifra>(`/api/panel/lista/${tablero}?${filtros}`);
  if (falta === "no-existe") return <p className="nada">Ya no hay pedidos en esta lista.</p>;
  if (!c) return <Espera falta={falta} />;
  const cuentaPedidos = c.formato === "cantidad" && c.lista.every((x) => x.aporte === 1);
  return (
    <>
      <header>
        <p className="tenue">{c.nombre}</p>
        <h2>{legible(c.valor, c.formato)}</h2>
        <p className="tenue">{c.explica}</p>
        {!cuentaPedidos && <p className="tenue">{c.promedio ? "Promedio" : "Suma"} de {c.lista.length} {c.lista.length === 1 ? "pedido" : "pedidos"}.</p>}
      </header>
      {!c.lista.length && <p className="nada">Ningún pedido.</p>}
      <ul className="lista-pedidos">
        {c.lista.map(({ pedido: p, aporte, nota }) => (
          <li key={p.id} className="abre" onClick={() => abrir({ pedido: p.id, lista: clave })}>
            <div>
              <button className="nombre" onClick={(e) => { e.stopPropagation(); abrir({ pedido: p.id, lista: clave }); }}>{p.contacto}</button>
              <small>{[ESTADOS[p.estado], p.confirmado_dia ? `confirmado el ${dia(p.confirmado_dia)}` : `creado el ${dia(p.creado_dia)}`, nota].filter(Boolean).join(" · ")}</small>
              {diferencia(p) !== 0 && <small className="falta">El total ({pesos(p.total)}) no coincide con sus productos ({pesos(p.total! - diferencia(p))})</small>}
            </div>
            <b>{cuentaPedidos ? (p.total === null ? "" : pesos(p.total)) : legible(aporte, c.formato)}</b>
          </li>
        ))}
      </ul>
    </>
  );
}
