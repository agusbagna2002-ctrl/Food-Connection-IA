"use client";

import { useRef, useState } from "react";
import { agregarNota, borrarContacto, cambiarContacto, pausar } from "@/app/acciones";
import { ETIQUETAS } from "@/src/derivacion";
import { ESTADOS, type Estado } from "@/src/estados";
import type { Consulta, FichaContacto, Hecho } from "@/src/panel";
import { Dato } from "./dato";
import { CON_VACIO } from "./ficha-pedido";
import { dia, diaYHora, enWhatsApp, nombreDe, ORIGENES, pesos, telefonoLegible } from "./formato";
import { usePanel } from "./panel";
import { Espera, useTraer } from "./panel-lateral";

type Datos = { ficha: FichaContacto; pedidos: Consulta[]; hechos: Hecho[]; charla: { rol: "cliente" | "ia"; texto: string; creado: string }[] };

const tipoDe = (p: Consulta) => ETIQUETAS[p.categoria as keyof typeof ETIQUETAS] ?? p.categoria;

export function FichaCliente({ id }: { id: string }) {
  const { datos, falta } = useTraer<Datos>(`/api/panel/clientes/${id}`);
  const { abrir, avisar, cerrar, hacer, preguntar } = usePanel();
  const [vista, setVista] = useState<"actividad" | "charla">("actividad");
  if (!datos) return <Espera falta={falta} />;
  const { ficha: c, pedidos, hechos, charla } = datos;
  const guardar = (campo: string) => (valor: string) => cambiarContacto(id, campo, valor);

  const borrar = () => preguntar({
    titulo: `¿Eliminar a ${nombreDe(c)}?`, boton: "Sí, eliminar todo",
    texto: `Se borran también sus mensajes${pedidos.length ? ` y ${pedidos.length === 1 ? "su pedido" : `sus ${pedidos.length} pedidos`}, que salen de Ventas` : ""}. No se puede deshacer.`,
    accion: async () => {
      if (!(await hacer(() => borrarContacto(id)))) return false;
      cerrar();
      avisar({ texto: "Cliente eliminado." });
      return true;
    },
  });

  return (
    <>
      <header>
        <p className="tenue">{ORIGENES[c.origen]}, desde el {dia(c.creado)}</p>
        <h2>{nombreDe(c)}</h2>
        <div className="botones">
          <button onClick={() => abrir({ nuevo: "pedido", para: id })}>Nuevo pedido</button>
          {c.telefono && <a className="boton secundario" href={enWhatsApp(c.telefono)} target="_blank" rel="noreferrer">WhatsApp</a>}
          {c.email && <a className="boton secundario" href={`mailto:${c.email}`}>Mail</a>}
        </div>
      </header>

      <section>
        <h3>Datos</h3>
        <div className="datos">
          <Dato etiqueta="Nombre" valor={c.nombre} vacio={c.nombre_whatsapp ?? "Agregar"} guardar={guardar("nombre")} />
          <Dato etiqueta="Particular o empresa" opciones={CON_VACIO} valor={c.tipo} guardar={guardar("tipo")} />
          <Dato etiqueta="Teléfono" tipo="tel" valor={telefonoLegible(c.telefono)} guardar={guardar("telefono")} />
          <Dato etiqueta="Mail" tipo="email" valor={c.email} guardar={guardar("email")} />
          <Dato etiqueta="Empresa" valor={c.empresa} guardar={guardar("empresa")} />
        </div>
        <Dato etiqueta="Notas" tipo="largo" valor={c.notas} guardar={guardar("notas")} />
      </section>

      <section>
        <h3>Pedidos <small>{pedidos.length}</small></h3>
        {pedidos.length ? (
          <ul className="sus-pedidos">
            {pedidos.map((p) => (
              <li key={p.id}>
                <button onClick={() => abrir({ pedido: p.id })}>
                  <span><b>{tipoDe(p)}</b><small>{dia(p.creado)}{p.fecha_evento && `, para el ${dia(p.fecha_evento)}`}</small></span>
                  {p.total != null && <b>{pesos(p.total)}</b>}
                  <em className={p.estado}>{ESTADOS[p.estado]}</em>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="tenue">Todavía no tiene pedidos.</p>}
      </section>

      <section>
        <div className="pestanas" role="group" aria-label="Historial">
          <button aria-pressed={vista === "actividad"} onClick={() => setVista("actividad")}>Actividad</button>
          <button aria-pressed={vista === "charla"} onClick={() => setVista("charla")}>Charla con la IA</button>
        </div>
        {vista === "actividad" ? (
          <>
            <Nota contacto={id} />
            <ol className="historia">{hechos.map((h) => <Suceso key={h.clave} h={h} pedido={pedidos.find((p) => p.id === h.consulta_id)} />)}</ol>
          </>
        ) : (
          <>
            <div className="pausa">
              <span className="tenue">{c.pausado ? "La IA está en pausa con este cliente." : "La IA le contesta a este cliente."}</span>
              <button className="secundario" onClick={() => void hacer(() => pausar(id, !c.pausado))}>{c.pausado ? "Reactivar" : "Pausar"}</button>
            </div>
            <div className="charla">{charla.map((m, i) => <p key={i} className={m.rol}>{m.texto}<small>{diaYHora(m.creado)}</small></p>)}</div>
            {!charla.length && <p className="tenue">Sin mensajes en los últimos 14 días.</p>}
          </>
        )}
      </section>
      <button className="enlace borrar" onClick={borrar}>Eliminar cliente</button>
    </>
  );
}

function Nota({ contacto }: { contacto: string }) {
  const { hacer } = usePanel();
  const [guardando, setGuardando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  return (
    <form
      className="nota"
      onSubmit={async (e) => {
        e.preventDefault();
        setGuardando(true);
        if (await hacer(() => agregarNota(contacto, campo.current!.value))) campo.current!.value = "";
        setGuardando(false);
      }}
    >
      <textarea ref={campo} rows={2} aria-label="Nota" placeholder="Anotá una llamada, un acuerdo, lo que haya que recordar" required />
      <button className="secundario" disabled={guardando} aria-busy={guardando}>Agregar nota</button>
    </form>
  );
}

function Suceso({ h, pedido }: { h: Hecho; pedido?: Consulta }) {
  const { abrir } = usePanel();
  const cual = pedido && <button className="enlace" onClick={() => abrir({ pedido: pedido.id })}>{tipoDe(pedido)}</button>;
  const quien = h.autor ?? "Alguien";
  return (
    <li className={h.tipo}>
      {h.tipo === "alta" && <p>Se cargó el cliente ({ORIGENES[h.texto]})</p>}
      {h.tipo === "pedido" && <p>Entró un pedido: {cual} ({ORIGENES[h.texto]})</p>}
      {h.tipo === "estado" && <p>{quien} pasó {cual ?? "un pedido eliminado"} a <b>{ESTADOS[h.texto as Estado]}</b></p>}
      {h.tipo === "cambio" && <p>{quien}: {h.texto}{cual && <> ({cual})</>}</p>}
      {h.tipo === "nota" && <><p className="tenue">Nota de {quien}</p><blockquote>{h.texto}</blockquote></>}
      <small>{diaYHora(h.creado)}</small>
    </li>
  );
}
