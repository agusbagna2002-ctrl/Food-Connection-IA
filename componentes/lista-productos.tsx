"use client";

import { useState, type FormEvent } from "react";
import { agregarRubro, cambiarRubro, eliminarRubro } from "@/app/acciones";
import type { FilaProducto } from "@/src/panel";
import { cumpleTodo, type Filtros, type Propiedad } from "@/src/propiedades";
import { useBorrarProducto } from "./ficha-producto";
import { dia, pesos, plano } from "./formato";
import { FiltrosPropios } from "./propiedades";
import { usePanel } from "./panel";

const productos = (n: number) => (n === 1 ? "1 producto" : `${n} productos`);
const BORRAR = "borrar:"; // no puede ser un rubro: los rubros van con "a:" adelante

export function ListaProductos({ lista, rubros, propiedades, hoy }: { lista: FilaProducto[]; propiedades: Propiedad[]; rubros: string[]; hoy: string }) {
  const { abrir, puede } = usePanel();
  const [texto, setTexto] = useState("");
  const [estado, setEstado] = useState("");
  const [propios, setPropios] = useState<Filtros>({});
  const [agregando, setAgregando] = useState(false);
  const palabras = plano(texto).split(/\s+/).filter(Boolean);
  const situacion = (p: FilaProducto) =>
    !p.activo ? "No se ofrece" : p.hasta !== null && p.hasta < hoy ? "Vencido" : p.efectivo === null && p.transferencia === null ? "Falta el precio" : "";
  const visibles = lista.filter((p) => {
    if (estado && (estado === "Se ofrece" ? ["No se ofrece", "Vencido"].includes(situacion(p)) : situacion(p) !== estado)) return false;
    if (!cumpleTodo(propiedades, p.propiedades, propios)) return false;
    const t = palabras.length ? plano(`${p.nombre} ${p.rubro} ${p.incluye ?? ""}`) : "";
    return palabras.every((x) => t.includes(x));
  });
  const filtra = Boolean(texto || estado || Object.keys(propios).length);
  const grupos = rubros.map((r) => ({ rubro: r, visibles: visibles.filter((p) => p.rubro === r) })).filter((g) => !filtra || g.visibles.length);

  return (
    <div className="pantalla">
      <div className="titulo">
        <div><h1>Productos</h1><p className="tenue">De acá saca la IA lo que ofrece y los precios.</p></div>
        {puede("cargar") && <div className="botones">
          <a className="boton secundario" href="/api/exportar/productos">Descargar</a>
          <button className="secundario" aria-expanded={agregando} onClick={() => setAgregando(true)}>Nuevo rubro</button>
          <button onClick={() => abrir({ nuevo: "producto" })}>Nuevo producto</button>
        </div>}
      </div>
      <div className="herramientas">
        <input type="search" aria-label="Buscar producto" placeholder="Buscar por nombre, rubro o lo que incluye" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <select aria-label="Estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todos los estados</option>
          {["Se ofrece", "No se ofrece", "Vencido", "Falta el precio"].map((e) => <option key={e}>{e}</option>)}
        </select>
        <FiltrosPropios propiedades={propiedades} filtros={propios} onCambio={setPropios} />
      </div>
      {agregando && <NombreRubro etiqueta="Nombre del rubro nuevo" boton="Agregar rubro" guardar={agregarRubro} listo="Rubro agregado al final de la lista." alTerminar={() => setAgregando(false)} />}
      {grupos.map((g) => (
        <section key={g.rubro} className="rubro" aria-label={g.rubro}>
          <Rubro nombre={g.rubro} suyos={lista.filter((p) => p.rubro === g.rubro)} otros={rubros.filter((r) => r !== g.rubro)} />
          <ul>{g.visibles.map((p) => <Fila key={p.id} p={p} situacion={situacion(p)} />)}</ul>
          {!g.visibles.length && <p className="vacio">Este rubro todavía no tiene productos.</p>}
        </section>
      ))}
      {!grupos.length && <p className="nada">{filtra ? "No hay productos con ese filtro." : "Todavía no hay productos. Empezá por agregar un rubro."}</p>}
    </div>
  );
}

function Fila({ p, situacion }: { p: FilaProducto; situacion: string }) {
  const { abrir, puede } = usePanel();
  const borrar = useBorrarProducto();
  return (
    <li className="abre" onClick={() => abrir({ producto: p.id })}>
      <div>
        <button className="nombre" onClick={(e) => { e.stopPropagation(); abrir({ producto: p.id }); }}>{p.nombre}</button>
        {p.incluye && <p className="incluye">{p.incluye}</p>}
      </div>
      <p className="estado">{situacion ? <em className="chip">{situacion}</em> : p.hasta && <small>Hasta el {dia(p.hasta)}</small>}</p>
      <p>{p.transferencia !== null && <>{pesos(p.transferencia)}<small>transferencia{p.lote && `, las ${p.lote}`}</small></>}</p>
      <p>{p.efectivo !== null && <>{pesos(p.efectivo)}<small>efectivo{p.lote && `, las ${p.lote}`}</small></>}</p>
      {puede("borrar") ? <button className="cruz" aria-label={`Eliminar ${p.nombre}`} title="Eliminar producto" onClick={(e) => { e.stopPropagation(); borrar(p); }}>×</button> : <span />}
    </li>
  );
}

function Rubro({ nombre, suyos, otros }: { nombre: string; suyos: FilaProducto[]; otros: string[] }) {
  const { abrir, avisar, hacer, preguntar, puede } = usePanel();
  const [editando, setEditando] = useState(false);

  const borrar = () => {
    const nombres = suyos.slice(0, 5).map((p) => p.nombre).join(", ") + (suyos.length > 5 ? ` y ${suyos.length - 5} más` : "");
    preguntar({
      titulo: `¿Eliminar el rubro "${nombre}"?`, boton: "Sí, eliminar rubro",
      texto: suyos.length
        ? `Estás por borrar un rubro que tiene ${productos(suyos.length)}: ${nombres}. Elegí qué pasa con ${suyos.length === 1 ? "él" : "ellos"}. No se puede deshacer.`
        : "Está vacío, así que no se borra ningún producto.",
      elegir: suyos.length ? {
        etiqueta: "Sus productos",
        opciones: { ...Object.fromEntries(otros.map((r) => [`a:${r}`, `Pasarlos a ${r}`])), [BORRAR]: `Eliminar también ${suyos.length === 1 ? "el producto" : `los ${suyos.length} productos`}` },
      } : undefined,
      accion: async (elegido) => {
        const pasarA = elegido.startsWith("a:") ? elegido.slice(2) : null;
        if (!(await hacer(() => eliminarRubro(nombre, pasarA ? { pasarA } : elegido === BORRAR ? "eliminar" : null)))) return false;
        avisar({ texto: pasarA ? `Rubro eliminado. Sus productos pasaron a ${pasarA}.` : "Rubro eliminado." });
        return true;
      },
    });
  };

  if (editando) {
    return <NombreRubro etiqueta="Nombre del rubro" boton="Guardar" inicial={nombre} guardar={(n) => cambiarRubro(nombre, n)} listo="Rubro renombrado." alTerminar={() => setEditando(false)} />;
  }
  return (
    <header>
      <h2>{nombre} <span>{suyos.length}</span></h2>
      {puede("cargar") && <button className="enlace" aria-label={`Agregar producto a ${nombre}`} onClick={() => abrir({ nuevo: "producto", rubro: nombre })}>Agregar producto</button>}
      {puede("cargar") && <button className="enlace" aria-label={`Renombrar ${nombre}`} onClick={() => setEditando(true)}>Renombrar</button>}
      {puede("borrar") && <button className="enlace" aria-label={`Eliminar rubro ${nombre}`} onClick={borrar}>Eliminar</button>}
    </header>
  );
}

function NombreRubro({ etiqueta, boton, inicial = "", guardar, listo, alTerminar }: {
  etiqueta: string; boton: string; inicial?: string; guardar: typeof agregarRubro; listo: string; alTerminar(): void;
}) {
  const { avisar, hacer } = usePanel();
  const [guardando, setGuardando] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nombre = String(new FormData(e.currentTarget).get("nombre")).trim();
    if (nombre === inicial) return alTerminar();
    setGuardando(true);
    const r = await hacer(() => guardar(nombre));
    setGuardando(false);
    if (!r) return;
    avisar({ texto: listo });
    alTerminar();
  }
  return (
    <form className="nombre-rubro" onSubmit={enviar} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); alTerminar(); } }}>
      <input name="nombre" aria-label={etiqueta} placeholder={etiqueta} defaultValue={inicial} maxLength={60} required autoFocus />
      <button disabled={guardando} aria-busy={guardando}>{boton}</button>
      <button type="button" className="secundario" disabled={guardando} onClick={alTerminar}>Cancelar</button>
    </form>
  );
}
