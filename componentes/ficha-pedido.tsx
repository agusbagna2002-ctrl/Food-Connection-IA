"use client";

import { useEffect, useRef, useState } from "react";
import { asociarCliente, borrarPedido, cambiarConsulta, guardarProductosDelPedido } from "@/app/acciones";
import { tiposDePedido } from "@/src/derivacion";
import { ESTADOS, type Estado } from "@/src/estados";
import type { Consulta } from "@/src/panel";
import { BuscarCliente } from "./buscar-cliente";
import { useTextos } from "./definiciones";
import { diaYHora, enWhatsApp, ORIGENES, pesos, telefonoLegible } from "./formato";
import { Historial } from "./historial";
import { usePanel } from "./panel";
import { DatosFicha } from "./propiedades";
import { Espera, useTraer } from "./panel-lateral";
import { desdeDetalle, ProductosPedido, type PedidoEditable } from "./productos-pedido";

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
  const textos = useTextos("pedido");
  const [cambiando, setCambiando] = useState(false);
  if (!c) return <Espera falta={falta} />;
  const guardar = (campo: string) => (valor: string) => cambiarConsulta(id, campo, valor);
  const abierta = ["nueva", "presupuestada", "esperando_pago"].includes(c.estado);
  return (
    <>
      <header>
        <p className="tenue">{ORIGENES[c.origen]}, {diaYHora(c.creado)}</p>
        <h2>{textos.opciones("categoria")[c.categoria] ?? c.categoria}{c.total != null && ` · ${pesos(c.total)}`}</h2>
      </header>

      <div className="etapas" role="group" aria-label={textos.etiqueta("estado")}>
        {(Object.entries(ESTADOS) as [Estado, string][]).map(([e, nombre]) => (
          <button key={e} className={e} aria-pressed={e === c.estado} disabled={!puede("cargar")} onClick={() => void mover(id, c.estado, e)}>{nombre}</button>
        ))}
      </div>
      {abierta && puede("cargar") && <button className="ancho" onClick={() => void mover(id, c.estado, "confirmada")}>El pago entró, confirmar pedido</button>}
      {c.confirmado_en && <p className="tenue">Confirmado por {c.confirmado_por}, {diaYHora(c.confirmado_en)}</p>}

      <section>
        <h3>{textos.etiqueta("contacto_id")}</h3>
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
        <h3>{textos.etiqueta("detalle")}</h3>
        <fieldset className="suelto" disabled={!puede("cargar")}><ProductosGuardados c={c} /></fieldset>
        {!puede("cargar") && !c.detalle?.length && <p className="tenue">Sin productos cargados.</p>}
      </section>

      <DatosFicha
        objeto="pedido" id={id} valores={c.propiedades}
        datos={{
          ...Object.fromEntries((["resumen", "total", "costo_envio", "tipo", "fecha_evento", "personas", "entrega", "horario", "responsable", "direccion"] as const).map((n) => [n, { valor: c[n], guardar: guardar(n) }])),
          categoria: { valor: c.categoria, opciones: tiposDePedido(c.categoria, textos.opciones("categoria")), guardar: guardar("categoria") },
        }}
      />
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
