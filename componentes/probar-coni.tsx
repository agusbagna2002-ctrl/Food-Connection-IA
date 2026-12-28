"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { probarConi } from "@/app/acciones";
import type { EstadoPrueba } from "@/src/prueba";
import { useTextos } from "./definiciones";
import { dia, pesos } from "./formato";
import { usePanel } from "./panel";

type Mensaje = { id: number; rol: "cliente" | "ia"; texto: string };
type Pedido = {
  id: number; categoria: string; responsable: string; estado: string; resumen: string; total: number | null; medio_pago: string | null; fecha_evento: string | null; personas: number | null;
  entrega: string | null; horario: string | null; direccion: string | null; detalle: { id: string; nombre: string; cantidad: number }[] | null;
};
const EJEMPLOS = ["Hola! Qué promos tienen para 20 personas?", "Quiero organizar un cumpleaños para 50", "Tienen algo sin TACC?", "Ya transferí, está confirmado?"];

/** Las negritas de WhatsApp. Los enlaces quedan como texto, para no abrirle un chat a una persona de verdad. */
const conNegritas = (texto: string): ReactNode[] => texto.split(/(\*[^*\n]+\*)/).map((t, i) => (i % 2 ? <b key={i}>{t.slice(1, -1)}</b> : t));

export function ProbarConi({ deEjemplo }: { deEjemplo: boolean }) {
  const { hacer } = usePanel();
  const [estado, setEstado] = useState<EstadoPrueba>();
  const [frenos, setFrenos] = useState<Record<number, string>>({});
  const [enviado, setEnviado] = useState<string>();
  const [texto, setTexto] = useState("");
  const charla = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const vuelta = useRef(0); // si se empieza de nuevo, la respuesta que venía en camino ya no va
  const mensajes = (estado?.mensajes ?? []) as unknown as Mensaje[];

  useEffect(() => { charla.current?.scrollTo(0, charla.current.scrollHeight); }, [mensajes.length, enviado]);

  async function mandar(que: string) {
    const limpio = que.trim();
    if (!limpio || enviado) return;
    const esta = vuelta.current;
    setEnviado(limpio);
    setTexto("");
    const r = await hacer(() => probarConi(limpio, estado));
    if (esta !== vuelta.current) return;
    setEnviado(undefined);
    if (!r) return setTexto(limpio); // no se pierde lo escrito
    setEstado(r.estado);
    const ultimo = (r.estado.mensajes as unknown as Mensaje[]).at(-1);
    if (r.frenada && ultimo) setFrenos((f) => ({ ...f, [ultimo.id]: r.frenada! }));
    campo.current?.focus();
  }
  function empezar() {
    vuelta.current++;
    setEstado(undefined); setFrenos({}); setEnviado(undefined); setTexto("");
    campo.current?.focus();
  }

  return (
    <>
      <div className="titulo">
        <div><h2>Probar a Coni</h2><p className="tenue">Escribile como si fueras un cliente. Usa las mismas instrucciones, productos y controles que en WhatsApp. No le llega nada a nadie y no queda nada guardado.</p></div>
        <button className="secundario" disabled={!estado && !enviado} onClick={empezar}>Empezar de nuevo</button>
      </div>
      {deEjemplo && <p className="aviso error">Falta cargar los teléfonos del equipo en Vercel (TELEFONO_ADMINISTRACION y TELEFONO_LUCA). Mientras tanto, los enlaces muestran un número de ejemplo.</p>}
      <div className="coni">
        <section className="chat" aria-label="Charla de prueba">
          <div ref={charla} className="globos" role="log" aria-live="polite">
            {!mensajes.length && !enviado && (
              <div className="nada">
                <p>Probá con uno de estos o escribí el tuyo.</p>
                <div className="botones">{EJEMPLOS.map((e) => <button key={e} className="secundario" onClick={() => void mandar(e)}>{e}</button>)}</div>
              </div>
            )}
            {mensajes.map((m) => (
              <div key={m.id} className={m.rol}>
                <p>{conNegritas(m.texto)}</p>
                {frenos[m.id] && <details><summary>Un control frenó la respuesta de Coni</summary><p>Iba a decir algo que no puede: un precio que no sale del catálogo o la confirmación de un pago. En su lugar pasó la charla a una persona. Esto había escrito:</p><blockquote>{frenos[m.id]}</blockquote></details>}
              </div>
            ))}
            {enviado && <><div className="cliente"><p>{enviado}</p></div><div className="ia" role="status" aria-label="Coni está escribiendo"><p className="escribiendo"><i /><i /><i /></p></div></>}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); void mandar(texto); }}>
            <textarea
              ref={campo} rows={1} maxLength={2000} aria-label="Mensaje" placeholder="Escribí un mensaje" value={texto} onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void mandar(texto); } }}
            />
            <button disabled={!texto.trim() || Boolean(enviado)} aria-busy={Boolean(enviado)}>Enviar</button>
          </form>
        </section>
        <Quedaria estado={estado} />
      </div>
    </>
  );
}

/** Lo que en WhatsApp habría quedado cargado en el panel. */
function Quedaria({ estado }: { estado?: EstadoPrueba }) {
  const [cliente, pedido] = [useTextos("cliente"), useTextos("pedido")];
  const c = estado?.contactos[0];
  const datos = ["nombre", "apellido", "email", "empresa", "fuente"].filter((n) => c?.[n]).map((n) => [cliente.etiqueta(n), String(c![n])]);
  const pedidos = (estado?.consultas ?? []) as unknown as Pedido[];
  return (
    <aside aria-label="Lo que cargaría en el panel">
      <h3>Lo que cargaría en el panel</h3>
      {!datos.length && !pedidos.length && <p className="tenue">Los datos del cliente y el pedido aparecen acá a medida que Coni los junta.</p>}
      {datos.length > 0 && <dl>{datos.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>}
      {pedidos.map((p) => (
        <div key={p.id} className="tarjeta-prueba">
          <b>{pedido.opciones("categoria")[p.categoria] ?? p.categoria}</b>
          <p className="tenue">Pasa a {pedido.opciones("responsable")[p.responsable] ?? p.responsable}, en {pedido.opciones("estado")[p.estado] ?? p.estado}</p>
          <p>{p.resumen}</p>
          {p.detalle?.length ? <ul>{p.detalle.map((l) => <li key={l.id}>{l.cantidad} x {l.nombre}</li>)}</ul> : null}
          <dl>{([
            [pedido.etiqueta("total"), p.total !== null && pesos(p.total)], [pedido.etiqueta("medio_pago"), p.medio_pago && pedido.opciones("medio_pago")[p.medio_pago]],
            [pedido.etiqueta("fecha_evento"), p.fecha_evento && dia(p.fecha_evento)], [pedido.etiqueta("personas"), p.personas], [pedido.etiqueta("entrega"), p.entrega && pedido.opciones("entrega")[p.entrega]],
            [pedido.etiqueta("horario"), p.horario], [pedido.etiqueta("direccion"), p.direccion],
          ] as const).filter(([, v]) => v).map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>
        </div>
      ))}
      {pedidos.length > 0 && <p className="tenue">Después de pasar la charla, Coni queda en pausa 12 horas con ese cliente, igual que en WhatsApp. Para otra prueba, empezá de nuevo.</p>}
    </aside>
  );
}
