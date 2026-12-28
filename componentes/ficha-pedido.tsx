"use client";

import { useEffect, useRef, useState } from "react";
import { asociarCliente, borrarPedido, cambiarConsulta, guardarProductosDelPedido } from "@/app/acciones";
import { ETIQUETAS, NOMBRES, tiposDePedido } from "@/src/derivacion";
import { ESTADOS, type Estado } from "@/src/estados";
import type { Consulta } from "@/src/panel";
import { BuscarCliente } from "./buscar-cliente";
import { Dato } from "./dato";
import { diaYHora, enWhatsApp, ORIGENES, pesos, telefonoLegible, TIPOS } from "./formato";
import { Historial } from "./historial";
import { usePanel } from "./panel";
import { DatosPropios } from "./propiedades";
import { Espera, useTraer } from "./panel-lateral";
import { desdeDetalle, ProductosPedido, type PedidoEditable } from "./productos-pedido";

export const ENTREGAS = { "": "Sin definir", retiro: "Retiro en San Telmo", envio: "Envío a domicilio" };
export const CON_VACIO = { "": "Sin definir", ...TIPOS };

export function useBorrarPedido() {
  const { preguntar, hacer, avisar, cerrar } = usePanel();
  return (c: Pick<Consulta, "id" | "contacto" | "total">, estabaAbierto = false) => preguntar({
    titulo: "¿Eliminar este pedido?", boton: "Sí, eliminar",
    texto: `Es de ${c.contacto}${c.total != null ? `, por ${pesos(c.total)}` : ""}. Se borra también de Ventas y no se puede deshacer. El cliente queda.`,
    accion: async () => {
      if (!(await hacer(() => borrarPedido(c.id)))) return false;
      if (estabaAbierto) cerrar();
      avisar({ texto: "Pedido eliminado." });
      return true;
    },
  });
}

export function FichaPedido({ id }: { id: string }) {
  const { datos: c, falta } = useTraer<Consulta>(`/api/panel/pedidos/${id}`);
  const { abrir, hacer, mover, puede } = usePanel();
  const borrar = useBorrarPedido();
  const [cambiando, setCambiando] = useState(false);
  if (!c) return <Espera falta={falta} />;
  const guardar = (campo: string) => (valor: string) => cambiarConsulta(id, campo, valor);
  const abierta = ["nueva", "presupuestada", "esperando_pago"].includes(c.estado);
  return (
    <>
      <header>
        <p className="tenue">{ORIGENES[c.origen]}, {diaYHora(c.creado)}</p>
        <h2>{ETIQUETAS[c.categoria as keyof typeof ETIQUETAS] ?? c.categoria}{c.total != null && ` · ${pesos(c.total)}`}</h2>
      </header>

      <div className="etapas" role="group" aria-label="Etapa">
        {(Object.entries(ESTADOS) as [Estado, string][]).map(([e, nombre]) => (
          <button key={e} className={e} aria-pressed={e === c.estado} disabled={!puede("cargar")} onClick={() => void mover(id, c.estado, e)}>{nombre}</button>
        ))}
      </div>
      {abierta && puede("cargar") && <button className="ancho" onClick={() => void mover(id, c.estado, "confirmada")}>El pago entró, confirmar pedido</button>}
      {c.confirmado_en && <p className="tenue">Confirmado por {c.confirmado_por}, {diaYHora(c.confirmado_en)}</p>}

      <section>
        <h3>Cliente</h3>
        <div className="asociado">
          <div>
            <button className="enlace" onClick={() => abrir({ cliente: c.contacto_id })}>{c.contacto}</button>
            <small>{[c.empresa, c.email].filter(Boolean).join(" · ")}</small>
          </div>
          {c.telefono && <a href={enWhatsApp(c.telefono)} target="_blank" rel="noreferrer">WhatsApp {telefonoLegible(c.telefono)}</a>}
          {puede("cargar") && <button className="enlace" aria-expanded={cambiando} onClick={() => setCambiando(!cambiando)}>{cambiando ? "Dejar este" : "Cambiar"}</button>}
        </div>
        {cambiando && (
          <BuscarCliente
            etiqueta="Buscar cliente" placeholder="Nombre, teléfono, mail o empresa" autoFocus onNuevo={() => abrir({ nuevo: "cliente", asociar: id })}
            onElegir={(x) => { setCambiando(false); void hacer(() => asociarCliente(id, x.id)); }}
          />
        )}
      </section>

      <section>
        <h3>Productos</h3>
        <fieldset className="suelto" disabled={!puede("cargar")}><ProductosGuardados c={c} /></fieldset>
        {!puede("cargar") && !c.detalle?.length && <p className="tenue">Sin productos cargados.</p>}
      </section>

      <section>
        <h3>Detalle</h3>
        <Dato etiqueta="Qué necesita" tipo="largo" valor={c.resumen} guardar={guardar("resumen")} />
        <div className="datos">
          <Dato etiqueta="Total sin envío ($)" tipo="numero" valor={c.total} guardar={guardar("total")} />
          <Dato etiqueta="Costo de envío ($)" tipo="numero" valor={c.costo_envio} guardar={guardar("costo_envio")} />
          <Dato etiqueta="Particular o empresa" opciones={CON_VACIO} valor={c.tipo} guardar={guardar("tipo")} />
          <Dato etiqueta="Tipo de pedido" opciones={tiposDePedido(c.categoria)} valor={c.categoria} guardar={guardar("categoria")} />
          <Dato etiqueta="Fecha" tipo="fecha" valor={c.fecha_evento} guardar={guardar("fecha_evento")} />
          <Dato etiqueta="Personas" tipo="numero" valor={c.personas} guardar={guardar("personas")} />
          <Dato etiqueta="Entrega" opciones={ENTREGAS} valor={c.entrega} guardar={guardar("entrega")} />
          <Dato etiqueta="Horario" valor={c.horario} guardar={guardar("horario")} />
          <Dato etiqueta="Responsable" opciones={NOMBRES} valor={c.responsable} guardar={guardar("responsable")} />
        </div>
        <Dato etiqueta="Dirección de envío" valor={c.direccion} guardar={guardar("direccion")} />
      </section>
      <DatosPropios objeto="pedido" id={id} valores={c.propiedades} />
      <section>
        <h3>Historial de cambios</h3>
        <Historial objeto="pedido" id={id} />
      </section>
      {puede("borrar") && <button className="enlace borrar" onClick={() => borrar(c, true)}>Eliminar pedido</button>}
    </>
  );
}

/** Guarda solo, un momento después del último cambio. */
function ProductosGuardados({ c }: { c: Consulta }) {
  const { hacer } = usePanel();
  const [valor, setValor] = useState(() => desdeDetalle(c.medio_pago, c.detalle));
  const pendiente = useRef<{ reloj: ReturnType<typeof setTimeout>; guardar(): void }>(undefined);
  const delServidor = JSON.stringify([c.medio_pago, c.detalle]);

  useEffect(() => {
    if (!pendiente.current) setValor(desdeDetalle(c.medio_pago, c.detalle));
  }, [delServidor]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al cerrar el panel no se pierde el último cambio.
  useEffect(() => () => {
    if (!pendiente.current) return;
    clearTimeout(pendiente.current.reloj);
    pendiente.current.guardar();
  }, []);

  function cambiar(nuevo: PedidoEditable) {
    setValor(nuevo);
    if (pendiente.current) clearTimeout(pendiente.current.reloj);
    const guardar = async () => {
      const este = pendiente.current;
      const r = await hacer(() => guardarProductosDelPedido(c.id, nuevo));
      if (pendiente.current !== este) return; // hubo otro cambio mientras guardaba
      pendiente.current = undefined;
      if (!r) setValor(desdeDetalle(c.medio_pago, c.detalle));
    };
    pendiente.current = { reloj: setTimeout(guardar, 500), guardar };
  }
  return <ProductosPedido valor={valor} onCambio={cambiar} />;
}
