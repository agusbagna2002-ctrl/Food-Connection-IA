"use client";

import { useState } from "react";
import { crearPedido } from "@/app/acciones";
import { tiposDePedido } from "@/src/derivacion";
import type { FichaContacto } from "@/src/panel";
import { BuscarCliente } from "./buscar-cliente";
import { useTextos } from "./definiciones";
import { nombreDe } from "./formato";
import { usePanel } from "./panel";
import { Espera, useTraer } from "./panel-lateral";
import { Campos, propiasDe } from "./propiedades";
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
  return datos ? <Formulario cliente={datos.ficha} /> : <Espera falta={falta} />;
}

function Formulario({ cliente }: { cliente: FichaContacto }) {
  const { abrir, avisar, hacer } = usePanel();
  const textos = useTextos("pedido");
  const [entrega, setEntrega] = useState("");
  const [tipo, setTipo] = useState<string | null>(cliente.tipo);
  const [productos, setProductos] = useState<PedidoEditable>({ medio_pago: "transferencia", lineas: [] });
  const [guardando, setGuardando] = useState(false);
  const suma = totalDe(productos.lineas);
  return (
    <form
      className="formulario"
      onChange={(e) => { const campo = e.target as unknown as HTMLSelectElement; if (campo.name === "entrega") setEntrega(campo.value); }}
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
      <Elegir etiqueta={textos.etiqueta("tipo", "El pedido es") + (textos.obligatoria("tipo") ? " *" : "")} opciones={textos.opciones("tipo")} valor={tipo} onCambio={setTipo} />
      <label>{textos.etiqueta("categoria")}
        <select name="categoria" defaultValue="pedido">{Object.entries(tiposDePedido(undefined, textos.opciones("categoria"))).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
      </label>
      <div>
        <h3>{textos.etiqueta("detalle")} <small className="opcional">Opcional</small></h3>
        <ProductosPedido valor={productos} onCambio={setProductos} />
      </div>
      <Campos
        objeto="pedido" sin={["tipo", "categoria"]} elegidos={{ entrega }}
        ajustes={{
          resumen: { ejemplo: "Para algo a medida o cualquier aclaración" },
          total: { ejemplo: suma ? suma.toLocaleString("es-AR") : "", ayuda: suma ? "Vacío usa la suma de los productos" : "", opcional: suma > 0 },
        }}
      />
      <button disabled={guardando} aria-busy={guardando}>Cargar pedido</button>
    </form>
  );
}
