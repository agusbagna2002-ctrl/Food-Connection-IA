"use client";

import { useEffect, useState } from "react";
import type { Producto } from "@/src/catalogo";
import { loteDe, type Linea, type MedioPago } from "@/src/cotizador";
import { Combo, type Opcion } from "./combo";
import { pesos, plano } from "./formato";

export type LineaEditable = { id: string; nombre: string; cantidad: number; precio: number; lote: number };
export type PedidoEditable = { medio_pago: MedioPago; lineas: LineaEditable[] };

export const desdeDetalle = (medio: string | null, detalle: Linea[] | null): PedidoEditable => ({
  medio_pago: medio === "efectivo" ? "efectivo" : "transferencia",
  lineas: (detalle ?? []).map((l) => ({ id: l.id, nombre: l.nombre, cantidad: l.cantidad, precio: l.precio, lote: loteDe(l) })),
});
const subtotal = (l: LineaEditable) => Math.round((l.precio * l.cantidad) / l.lote);
export const totalDe = (lineas: LineaEditable[]) => lineas.reduce((s, l) => s + subtotal(l), 0);

let catalogo: Promise<Producto[]> | undefined;
const pedirCatalogo = () => (catalogo ??= fetch("/api/panel/productos").then((r) => r.json() as Promise<Producto[]>)
  .catch((e) => { catalogo = undefined; throw e; })
  .finally(() => setTimeout(() => { catalogo = undefined; }, 60_000)));

/** Número que se confirma al salir del campo, para no recalcular con lo que está a medio escribir. */
function Numero({ etiqueta, valor, minimo, onCambio }: { etiqueta: string; valor: number; minimo: number; onCambio(n: number): void }) {
  const [texto, setTexto] = useState<string>();
  const confirmar = () => {
    if (texto === undefined) return;
    const n = Number(texto.replace(/[$.\s]/g, "") || 0);
    if (Number.isInteger(n) && n >= minimo && n !== valor) onCambio(n);
    setTexto(undefined);
  };
  return (
    <input
      aria-label={etiqueta} inputMode="numeric" value={texto ?? valor.toLocaleString("es-AR")}
      onFocus={(e) => e.target.select()} onChange={(e) => setTexto(e.target.value)} onBlur={confirmar}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === "Escape") { e.preventDefault(); setTexto(undefined); }
      }}
    />
  );
}

export function ProductosPedido({ valor, onCambio }: { valor: PedidoEditable; onCambio(p: PedidoEditable): void }) {
  const { medio_pago: medio, lineas } = valor;
  const [productos, setProductos] = useState<Producto[]>([]);
  useEffect(() => { pedirCatalogo().then(setProductos, () => {}); }, []);

  const poner = (nuevas: LineaEditable[]) => onCambio({ medio_pago: medio, lineas: nuevas });
  const cambiar = (n: number, c: Partial<LineaEditable>) => poner(lineas.map((l, i) => (i === n ? { ...l, ...c } : l)));
  function agregar(p: Producto) {
    const lote = p.lote ?? 1;
    const n = lineas.findIndex((l) => l.id === p.id);
    if (n >= 0) return cambiar(n, { cantidad: lineas[n]!.cantidad + lote });
    poner([...lineas, { id: p.id, nombre: p.nombre, cantidad: lote, precio: p[medio] ?? 0, lote }]);
  }
  /** Cambia los precios que venían del catálogo. Los que alguien escribió a mano quedan. */
  const pagarEn = (nuevo: MedioPago) => onCambio({
    medio_pago: nuevo,
    lineas: lineas.map((l) => {
      const p = productos.find((x) => x.id === l.id);
      return p && l.precio === (p[medio] ?? 0) ? { ...l, precio: p[nuevo] ?? 0 } : l;
    }),
  });

  async function buscar(q: string): Promise<Opcion[]> {
    const todos = await pedirCatalogo();
    const palabras = plano(q).split(/\s+/);
    const tiene = (t: string) => { const limpio = plano(t); return palabras.every((x) => limpio.includes(x)); };
    const porNombre = todos.filter((p) => tiene(`${p.nombre} ${p.rubro}`));
    const porContenido = todos.filter((p) => !porNombre.includes(p) && tiene(`${p.nombre} ${p.incluye ?? ""}`));
    return [
      ...[...porNombre, ...porContenido].map((p) => ({
        clave: p.id, grupo: porNombre.includes(p) ? p.rubro : "Packs y productos que lo incluyen", titulo: p.nombre, elegir: () => agregar(p),
        detalle: `${p[medio] === null ? "Sin precio cargado" : pesos(p[medio])}${p.lote ? `, las ${p.lote}` : ""}`,
      })),
      ...(q ? [{
        clave: "libre", grupo: "Fuera del catálogo", titulo: `Agregar "${q}" como personalizado`,
        elegir: () => poner([...lineas, { id: `libre-${Date.now()}`, nombre: q.slice(0, 200), cantidad: 1, precio: 0, lote: 1 }]),
      }] : []),
    ];
  }

  return (
    <div className="productos-pedido">
      <Combo etiqueta="Agregar producto" placeholder="Buscá un producto o escribí algo personalizado" buscar={buscar} />
      {lineas.length > 0 && (
        <>
          <ul>
            {lineas.map((l, n) => (
              <li key={l.id}>
                <span className="nombre">{l.nombre}{l.lote > 1 && <small>Precio por {l.lote}</small>}{!l.precio && <small className="falta">Falta el precio</small>}</span>
                <span className="paso">
                  <button type="button" aria-label={`Restar ${l.nombre}`} disabled={l.cantidad <= l.lote} onClick={() => cambiar(n, { cantidad: l.cantidad - l.lote })}>−</button>
                  <Numero etiqueta={`Cantidad de ${l.nombre}`} valor={l.cantidad} minimo={1} onCambio={(cantidad) => cambiar(n, { cantidad })} />
                  <button type="button" aria-label={`Sumar ${l.nombre}`} onClick={() => cambiar(n, { cantidad: l.cantidad + l.lote })}>+</button>
                </span>
                <span className="precio">$<Numero etiqueta={`Precio de ${l.nombre}`} valor={l.precio} minimo={0} onCambio={(precio) => cambiar(n, { precio })} /></span>
                <b>{pesos(subtotal(l))}</b>
                <button type="button" className="cruz" aria-label={`Quitar ${l.nombre}`} onClick={() => poner(lineas.filter((_, i) => i !== n))}>×</button>
              </li>
            ))}
          </ul>
          <div className="cierre">
            <Elegir etiqueta="Paga en" opciones={{ transferencia: "Transferencia", efectivo: "Efectivo" }} valor={medio} onCambio={(m) => pagarEn(m as MedioPago)} />
            <p>Suma <b>{pesos(totalDe(lineas))}</b></p>
          </div>
        </>
      )}
    </div>
  );
}

export function Elegir({ etiqueta, opciones, valor, onCambio }: { etiqueta: string; opciones: Record<string, string>; valor: string | null; onCambio(v: string): void }) {
  return (
    <fieldset className="elegir">
      <legend>{etiqueta}</legend>
      {Object.entries(opciones).map(([v, n]) => <button key={v} type="button" aria-pressed={v === valor} onClick={() => onCambio(v)}>{n}</button>)}
    </fieldset>
  );
}
