"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { FilaContacto } from "@/src/panel";
import type { Filtros as Propios, Propiedad } from "@/src/propiedades";
import { useBorrarCliente } from "./ficha-cliente";
import { useTextos } from "./definiciones";
import { ORIGENES, pesos, telefonoLegible } from "./formato";
import { FiltrosPropios } from "./propiedades";
import { usePanel } from "./panel";

type Filtros = { q: string; origen: string; tipo: string; p: number };

export function ListaClientes({ filas, hayMas, filtros, fuentes, propiedades, propios }: { propiedades: Propiedad[]; propios: Propios; filas: FilaContacto[]; hayMas: boolean; filtros: Filtros; fuentes: string[] }) {
  const { abrir, puede } = usePanel();
  const borrar = useBorrarCliente();
  const textos = useTextos("cliente");
  const tipos = textos.opciones("tipo");
  const router = useRouter();
  const [buscando, buscar] = useTransition();
  const [texto, setTexto] = useState(filtros.q);
  const ultimo = useRef(filtros.q);
  const ir = (cambio: Partial<Filtros>, suyos?: Propios) => {
    const q = new URLSearchParams(window.location.search);
    if (suyos) for (const { nombre } of propiedades) suyos[nombre] ? q.set(`p.${nombre}`, suyos[nombre]) : q.delete(`p.${nombre}`);
    for (const [k, v] of Object.entries({ p: 1, ...cambio })) v && v !== 1 ? q.set(k, String(v)) : q.delete(k);
    buscar(() => router.replace(`/contactos?${q}`, { scroll: false }));
  };
  useEffect(() => {
    if (texto.trim() === ultimo.current) return;
    const t = setTimeout(() => { ultimo.current = texto.trim(); ir({ q: texto.trim() }); }, 250);
    return () => clearTimeout(t);
  }, [texto]); // eslint-disable-line react-hooks/exhaustive-deps

  const canales = Object.entries(ORIGENES);
  const otras = fuentes.filter((f) => !canales.some(([v, n]) => [v, n.toLowerCase()].includes(f.toLowerCase())));
  const filtra = Boolean(filtros.q || filtros.origen || filtros.tipo || Object.keys(propios).length);
  return (
    <>
      <div className="herramientas">
        <input type="search" aria-label="Buscar cliente" placeholder="Buscar por nombre, celular, mail, empresa, DNI o CUIT" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <select aria-label={textos.etiqueta("tipo")} value={filtros.tipo} onChange={(e) => ir({ tipo: e.target.value })}>
          <option value="">Particulares y empresas</option>
          {Object.entries(tipos).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <select aria-label="Origen" value={filtros.origen} onChange={(e) => ir({ origen: e.target.value })}>
          <option value="">Todos los orígenes</option>
          {otras.map((f) => <option key={f} value={f}>{f}</option>)}
          {canales.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <FiltrosPropios propiedades={propiedades} filtros={propios} onCambio={(f) => ir({}, f)} />
      </div>
      <div className="tabla" aria-busy={buscando}>
        <table>
          <thead><tr><th>{textos.etiqueta("nombre")}</th><th>{textos.etiqueta("tipo", "Tipo")}</th><th>{textos.etiqueta("telefono")}</th><th>{textos.etiqueta("email")}</th><th>{textos.etiqueta("empresa")}</th><th>{textos.etiqueta("fuente", "Origen")}</th><th>Pedidos</th><th>Compró</th><th aria-label="Eliminar" /></tr></thead>
          <tbody>
            {filas.map((c) => (
              <tr key={c.id} className="abre" onClick={() => abrir({ cliente: c.id })}>
                <td><button className="nombre" onClick={(e) => { e.stopPropagation(); abrir({ cliente: c.id }); }}>{c.nombre}</button></td>
                <td>{c.tipo && <em className={`chip ${c.tipo}`}>{tipos[c.tipo]}</em>}</td>
                <td className="tel">{telefonoLegible(c.telefono)}</td><td>{c.email}</td><td>{c.empresa}</td>
                <td>{c.fuente ?? ORIGENES[c.origen]}</td><td>{c.consultas || ""}</td><td>{c.comprado ? pesos(c.comprado) : ""}</td>
                <td>{puede("borrar") && <button className="cruz" aria-label={`Eliminar a ${c.nombre}`} title="Eliminar cliente" onClick={(e) => { e.stopPropagation(); borrar({ id: c.id, nombre: c.nombre, pedidos: c.consultas }); }}>×</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filas.length && <p className="nada">{filtra ? "No hay clientes con ese filtro." : "Todavía no hay clientes. Los que escriben por WhatsApp o piden por la web aparecen solos."}</p>}
      </div>
      <div className="botones">
        {filtros.p > 1 && <button className="secundario" onClick={() => ir({ p: filtros.p - 1 })}>Anteriores</button>}
        {hayMas && <button className="secundario" onClick={() => ir({ p: filtros.p + 1 })}>Siguientes</button>}
      </div>
    </>
  );
}

export function BotonesClientes() {
  const { abrir, puede } = usePanel();
  if (!puede("cargar")) return null;
  return (
    <div className="botones">
      <Link className="boton secundario" href="/contactos/importar">Importar planilla</Link>
      <a className="boton secundario" href="/api/exportar/contactos">Descargar</a>
      <button onClick={() => abrir({ nuevo: "cliente" })}>Nuevo cliente</button>
    </div>
  );
}
