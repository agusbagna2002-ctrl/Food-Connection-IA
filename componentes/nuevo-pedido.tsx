"use client";

import { useState } from "react";
import { crearPedido } from "@/app/acciones";
import { tiposDePedido } from "@/src/derivacion";
import type { FichaContacto } from "@/src/panel";
import { BuscarCliente } from "./buscar-cliente";
import { ENTREGAS } from "./ficha-pedido";
import { nombreDe, TIPOS } from "./formato";
import { usePanel } from "./panel";
import { Espera, useTraer } from "./panel-lateral";
import { CamposPropios, propiasDe } from "./propiedades";
import { Elegir, ProductosPedido, totalDe, type PedidoEditable } from "./productos-pedido";

export function NuevoPedido({ para }: { para: string | null }) {
  return (
    <>
      <header><h2>Nuevo pedido</h2></header>
      {para ? <ConCliente id={para} /> : <ElegirCliente />}
    </>
  );
}

function ElegirCliente() {
  const { abrir } = usePanel();
  return (
    <section>
      <h3>¿De quién es?</h3>
      <BuscarCliente
        etiqueta="Buscar cliente" placeholder="Nombre, teléfono, mail o empresa" autoFocus
        onElegir={(c) => abrir({ nuevo: "pedido", para: c.id })} onNuevo={() => abrir({ nuevo: "cliente", luego: "pedido" })}
      />
    </section>
  );
}

function ConCliente({ id }: { id: string }) {
  const { datos, falta } = useTraer<{ ficha: FichaContacto }>(`/api/panel/clientes/${id}`);
  return datos ? <Campos cliente={datos.ficha} /> : <Espera falta={falta} />;
}

function Campos({ cliente }: { cliente: FichaContacto }) {
  const { abrir, avisar, hacer } = usePanel();
  const [tipo, setTipo] = useState<string | null>(cliente.tipo);
  const [productos, setProductos] = useState<PedidoEditable>({ medio_pago: "transferencia", lineas: [] });
  const [guardando, setGuardando] = useState(false);
  const suma = totalDe(productos.lineas);
  return (
    <form
      className="formulario"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const campos = { ...Object.fromEntries(f), propiedades: propiasDe(f) };
        setGuardando(true);
        const r = await hacer(() => crearPedido({ ...campos, contacto: cliente.id, tipo, productos }));
        setGuardando(false);
        if (!r) return;
        avisar({ texto: "Pedido cargado." });
        abrir({ pedido: r.id });
      }}
    >
      <div className="asociado">
        <b>{nombreDe(cliente)}</b>
        <button type="button" className="enlace" onClick={() => abrir({ nuevo: "pedido" })}>Cambiar cliente</button>
      </div>
      <Elegir etiqueta="El pedido es" opciones={TIPOS} valor={tipo} onCambio={setTipo} />
      <label>Tipo de pedido
        <select name="categoria" defaultValue="pedido">{Object.entries(tiposDePedido()).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
      </label>
      <div>
        <h3>Productos <small className="opcional">Opcional</small></h3>
        <ProductosPedido valor={productos} onCambio={setProductos} />
      </div>
      <label>Qué necesita<textarea name="resumen" rows={3} placeholder="Para algo a medida o cualquier aclaración" /></label>
      <div className="fila">
        <label>Fecha<input name="fecha_evento" type="date" /></label>
        <label>Personas<input name="personas" inputMode="numeric" /></label>
      </div>
      <div className="fila">
        <label>Entrega<select name="entrega" defaultValue="">{Object.entries(ENTREGAS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <label>Horario<input name="horario" maxLength={60} /></label>
      </div>
      <label>Dirección de envío<input name="direccion" maxLength={300} /></label>
      <div className="fila">
        <label>Total sin envío ($)<input name="total" inputMode="numeric" placeholder={suma ? suma.toLocaleString("es-AR") : ""} /><small>{suma ? "Vacío usa la suma de los productos" : ""}</small></label>
        <label>Costo de envío ($)<input name="costo_envio" inputMode="numeric" /></label>
      </div>
      <CamposPropios objeto="pedido" />
      <button disabled={guardando} aria-busy={guardando}>Cargar pedido</button>
    </form>
  );
}
