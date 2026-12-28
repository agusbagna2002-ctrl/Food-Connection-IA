"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FilaContacto } from "@/src/panel";
import { ORIGENES, pesos, telefonoLegible, TIPOS } from "./formato";
import { usePanel } from "./panel";

type Filtros = { q: string; origen: string; tipo: string; p: number };

export function ListaClientes({ filas, hayMas, filtros }: { filas: FilaContacto[]; hayMas: boolean; filtros: Filtros }) {
  const { abrir } = usePanel();
  const router = useRouter();
  const [buscando, buscar] = useTransition();
  const [texto, setTexto] = useState(filtros.q);
  const ultimo = useRef(filtros.q);
  const ir = (cambio: Partial<Filtros>) => {
    const q = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries({ p: 1, ...cambio })) v && v !== 1 ? q.set(k, String(v)) : q.delete(k);
    buscar(() => router.replace(`/contactos?${q}`, { scroll: false }));
  };
  useEffect(() => {
    if (texto.trim() === ultimo.current) return;
    const t = setTimeout(() => { ultimo.current = texto.trim(); ir({ q: texto.trim() }); }, 250);
    return () => clearTimeout(t);
  }, [texto]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="herramientas">
        <input type="search" aria-label="Buscar cliente" placeholder="Nombre, teléfono, mail o empresa" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <select aria-label="Particular o empresa" value={filtros.tipo} onChange={(e) => ir({ tipo: e.target.value })}>
          <option value="">Particulares y empresas</option>
          {Object.entries(TIPOS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <select aria-label="Origen" value={filtros.origen} onChange={(e) => ir({ origen: e.target.value })}>
          <option value="">Todos los orígenes</option>
          {Object.entries(ORIGENES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
      </div>
      <div className="tabla" aria-busy={buscando}>
        <table>
          <thead><tr><th>Nombre</th><th>Tipo</th><th>Teléfono</th><th>Mail</th><th>Empresa</th><th>Origen</th><th>Pedidos</th><th>Compró</th></tr></thead>
          <tbody>
            {filas.map((c) => (
              <tr key={c.id} className="abre" onClick={() => abrir({ cliente: c.id })}>
                <td><button className="enlace" onClick={(e) => { e.stopPropagation(); abrir({ cliente: c.id }); }}>{c.nombre}</button></td>
                <td>{c.tipo && <em className={`chip ${c.tipo}`}>{TIPOS[c.tipo]}</em>}</td>
                <td className="tel">{telefonoLegible(c.telefono)}</td><td>{c.email}</td><td>{c.empresa}</td>
                <td>{ORIGENES[c.origen]}</td><td>{c.consultas || ""}</td><td>{c.comprado ? pesos(c.comprado) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filas.length && <p className="tenue vacio">No hay clientes para mostrar.</p>}
      </div>
      <div className="filtros">
        {filtros.p > 1 && <button className="secundario" onClick={() => ir({ p: filtros.p - 1 })}>Anteriores</button>}
        {hayMas && <button className="secundario" onClick={() => ir({ p: filtros.p + 1 })}>Siguientes</button>}
      </div>
    </>
  );
}

export function BotonNuevoCliente() {
  const { abrir } = usePanel();
  return <button onClick={() => abrir({ nuevo: "cliente" })}>Cargar cliente</button>;
}
