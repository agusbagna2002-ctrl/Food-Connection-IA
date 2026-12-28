"use client";

import { useEffect, useMemo, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { NOMBRES, tiposDePedido } from "@/src/derivacion";
import { ESTADOS, type Estado } from "@/src/estados";
import type { Consulta } from "@/src/panel";
import { cumpleTodo, type Filtros, type Propiedad } from "@/src/propiedades";
import { useTextos } from "./definiciones";
import { useBorrarPedido } from "./ficha-pedido";
import { dia, entregaLegible, ORIGENES, pesos, plano } from "./formato";
import { FiltrosPropios } from "./propiedades";
import { usePanel } from "./panel";

const productosDe = (c: Consulta) => (c.detalle ?? []).map((l) => `${l.cantidad} x ${l.nombre}`).join(", ");
const buscable = (c: Consulta, tipo: string) =>
  plano([c.contacto, c.empresa, c.telefono, c.email, c.resumen, productosDe(c), tipo, c.direccion].filter(Boolean).join(" "));

export function Tablero({ consultas, propiedades, hoy, desde, hasta }: { consultas: Consulta[]; propiedades: Propiedad[]; hoy: string; desde?: string; hasta?: string }) {
  const { abrir, mover, puede } = usePanel();
  const textos = useTextos("pedido");
  const nombres = textos.opciones("categoria");
  const tipoDe = (c: Consulta) => nombres[c.categoria] ?? c.categoria;
  const [pasando, pasar] = useTransition();
  // La tarjeta cambia de columna al soltarla. Si el servidor falla, vuelve sola.
  const [visibles, adelantar] = useOptimistic(consultas, (todas, m: { id: string; estado: Estado }) =>
    todas.map((c) => (c.id === m.id ? { ...c, estado: m.estado } : c)));
  const [texto, setTexto] = useState("");
  const [de, setDe] = useState("");
  const [tipo, setTipo] = useState("");
  const [categoria, setCategoria] = useState("");
  const [origen, setOrigen] = useState("");
  const [propios, setPropios] = useState<Filtros>({});
  const [llevando, setLlevando] = useState<Consulta>();
  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }));

  const filtradas = useMemo(() => {
    const palabras = plano(texto).split(/\s+/).filter(Boolean);
    return visibles.filter((c) => {
      if ((de && c.responsable !== de) || (tipo && c.tipo !== tipo) || (categoria && c.categoria !== categoria) || (origen && c.origen !== origen) || !cumpleTodo(propiedades, c.propiedades, propios)) return false;
      const t = palabras.length ? buscable(c, tipoDe(c)) : "";
      return palabras.every((p) => t.includes(p));
    });
  }, [visibles, texto, de, tipo, categoria, origen, propiedades, propios, nombres]); // eslint-disable-line react-hooks/exhaustive-deps
  // Las alergias y los reclamos solo se ofrecen si hay alguno en el tablero.
  const categorias = Object.assign(tiposDePedido(categoria, nombres), ...consultas.map((c) => ({ [c.categoria]: tipoDe(c) })));
  const hayFiltro = Boolean(texto || de || tipo || categoria || origen || Object.keys(propios).length || desde || hasta);

  return (
    <div className="pantalla pedidos">
      <div className="titulo">
        <h1>Pedidos</h1>
        {puede("cargar") && <button onClick={() => abrir({ nuevo: "pedido" })}>Nuevo pedido</button>}
      </div>
      <div className="herramientas">
        <input type="search" aria-label="Buscar pedido" placeholder="Buscar por cliente, producto o detalle" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <FiltroFechas hoy={hoy} desde={desde} hasta={hasta} />
        <select aria-label={textos.etiqueta("categoria")} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="">Todos los tipos de pedido</option>
          {Object.entries<string>(categorias).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <select aria-label="Quién lo creó" value={origen} onChange={(e) => setOrigen(e.target.value)}>
          <option value="">Creados por cualquiera</option>
          <option value="whatsapp">Creados por la IA</option>
          <option value="catalogo">Entraron por el catálogo</option>
          <option value="formulario">Entraron por el formulario web</option>
          <option value="manual">Cargados a mano</option>
        </select>
        <select aria-label={textos.etiqueta("responsable")} value={de} onChange={(e) => setDe(e.target.value)}>
          <option value="">Todos los responsables</option>
          {Object.entries(NOMBRES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <select aria-label={textos.etiqueta("tipo")} value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Particulares y empresas</option>
          {Object.entries(textos.opciones("tipo")).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <FiltrosPropios propiedades={propiedades} filtros={propios} onCambio={setPropios} />
      </div>
      <DndContext
        id="tablero" sensors={sensores}
        onDragStart={(e) => setLlevando(consultas.find((c) => c.id === e.active.id))}
        onDragCancel={() => setLlevando(undefined)}
        onDragEnd={(e) => {
          setLlevando(undefined);
          const c = visibles.find((x) => x.id === e.active.id);
          const estado = e.over?.id as Estado | undefined;
          if (c && estado) void mover(c.id, c.estado, estado, (guardar) => pasar(async () => { adelantar({ id: c.id, estado }); await guardar(); }));
        }}
      >
        {!consultas.length && !hayFiltro && (
          <p className="nada">Todavía no hay pedidos. Los de WhatsApp y la web aparecen solos{puede("cargar") && <>, y con <b>Nuevo pedido</b> los cargás a mano</>}.</p>
        )}
        <div className="tablero" aria-busy={pasando}>
          {(Object.entries(ESTADOS) as [Estado, string][]).map(([estado, nombre]) => (
            <Columna key={estado} estado={estado} nombre={nombre} consultas={filtradas.filter((c) => c.estado === estado)} hayFiltro={hayFiltro} />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>{llevando && <Tarjeta c={llevando} flota />}</DragOverlay>
      </DndContext>
    </div>
  );
}

function Columna({ estado, nombre, consultas, hayFiltro }: { estado: Estado; nombre: string; consultas: Consulta[]; hayFiltro: boolean }) {
  const { puede } = usePanel();
  const { setNodeRef, isOver } = useDroppable({ id: estado });
  const suma = consultas.reduce((s, c) => s + (c.total ?? 0), 0);
  return (
    <section ref={setNodeRef} className={`${estado}${isOver ? " encima" : ""}`} aria-label={nombre}>
      <h2>{nombre} <span>{consultas.length}</span></h2>
      <p className="suma">{suma > 0 && pesos(suma)}</p>
      <div className="pila">
      {consultas.map((c) => <Arrastrable key={c.id} c={c} />)}
      {!consultas.length && <p className="vacio">{hayFiltro ? "Nada con este filtro" : puede("cargar") ? "Soltá un pedido acá" : "Sin pedidos"}</p>}
      </div>
    </section>
  );
}

function Arrastrable({ c }: { c: Consulta }) {
  const { puede } = usePanel();
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: c.id, disabled: !puede("cargar") });
  return <div ref={setNodeRef} {...listeners} className={isDragging ? "en-vuelo" : undefined}><Tarjeta c={c} /></div>;
}

function Tarjeta({ c, flota }: { c: Consulta; flota?: boolean }) {
  const { abrir, puede } = usePanel();
  const borrar = useBorrarPedido();
  const textos = useTextos("pedido");
  const productos = productosDe(c);
  const entrega = entregaLegible(c, textos);
  return (
    <article className={flota ? "flota" : undefined} onClick={() => abrir({ pedido: c.id })}>
      <button className="nombre" onClick={(e) => { e.stopPropagation(); abrir({ pedido: c.id }); }}>{c.contacto}</button>
      {puede("borrar") && <button
        className="cruz" aria-label={`Eliminar pedido de ${c.contacto}`} title="Eliminar pedido"
        onClick={(e) => { e.stopPropagation(); borrar(c); }}
      >×</button>}
      <p className="tenue">{textos.opciones("categoria")[c.categoria] ?? c.categoria}{c.tipo && <em className={`chip ${c.tipo}`}>{textos.opciones("tipo")[c.tipo]}</em>}</p>
      {(productos || c.resumen) && <p className="resumen">{productos || c.resumen}</p>}
      {c.total != null && <p><b>{pesos(c.total)}</b></p>}
      {(c.fecha_evento || entrega) && <p>{[c.fecha_evento && `Para el ${dia(c.fecha_evento)}`, entrega].filter(Boolean).join(" · ")}</p>}
      <p className="pie-tarjeta">{NOMBRES[c.responsable as keyof typeof NOMBRES] ?? c.responsable} · {ORIGENES[c.origen]} · {dia(c.creado)}</p>
    </article>
  );
}

const restar = (hoy: string, dias: number) => new Date(Date.parse(hoy) - dias * 86_400_000).toISOString().slice(0, 10);

/** Por fecha de creación. Lo resuelve el servidor, para traer también lo cerrado hace mucho. */
function FiltroFechas({ hoy, desde, hasta }: { hoy: string; desde?: string; hasta?: string }) {
  const router = useRouter();
  const [cargando, cargar] = useTransition();
  const periodos: Record<string, [string, string]> = {
    hoy: [hoy, hoy], semana: [restar(hoy, 6), hoy], mes: [restar(hoy, 29), hoy], este: [`${hoy.slice(0, 7)}-01`, hoy],
  };
  const elegido = !desde && !hasta ? "" : Object.entries(periodos).find(([, [d, h]]) => d === desde && h === hasta)?.[0] ?? "otro";
  const [aMano, setAMano] = useState(elegido === "otro");
  useEffect(() => { if (elegido === "otro") setAMano(true); }, [elegido]);
  const ir = (d?: string, h?: string) => {
    const q = new URLSearchParams(window.location.search);
    for (const [k, v] of [["desde", d], ["hasta", h]] as const) v ? q.set(k, v) : q.delete(k);
    cargar(() => router.replace(`/?${q}`, { scroll: false }));
  };
  return (
    <div className="fechas" aria-busy={cargando}>
      <select
        aria-label="Fecha de creación" value={aMano ? "otro" : elegido}
        onChange={(e) => {
          setAMano(e.target.value === "otro");
          if (e.target.value !== "otro") ir(...(periodos[e.target.value] ?? []));
        }}
      >
        <option value="">Creados en cualquier fecha</option>
        <option value="hoy">Creados hoy</option>
        <option value="semana">Creados en los últimos 7 días</option>
        <option value="mes">Creados en los últimos 30 días</option>
        <option value="este">Creados este mes</option>
        <option value="otro">Elegir fechas</option>
      </select>
      {aMano && (
        <>
          <input key={`d${desde}`} type="date" aria-label="Creados desde" defaultValue={desde} max={hasta} onBlur={(e) => e.target.value !== (desde ?? "") && ir(e.target.value, hasta)} />
          <input key={`h${hasta}`} type="date" aria-label="Creados hasta" defaultValue={hasta} min={desde} onBlur={(e) => e.target.value !== (hasta ?? "") && ir(desde, e.target.value)} />
        </>
      )}
    </div>
  );
}
