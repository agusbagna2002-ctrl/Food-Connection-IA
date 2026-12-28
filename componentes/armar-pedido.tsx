"use client";

import { useState, useTransition } from "react";
import { enviarPedido } from "@/app/acciones";
import type { Producto } from "@/src/catalogo";
import type { MedioPago } from "@/src/cotizador";
import type { ResultadoWeb } from "@/src/pedido-web";
import { pesos } from "./formato";
import { Campo } from "./formularios";

export function ArmarPedido({ productos }: { productos: Producto[] }) {
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [medio, setMedio] = useState<MedioPago>("transferencia");
  const [resultado, setResultado] = useState<ResultadoWeb>();
  const [enviando, enviar] = useTransition();

  const elegidos = productos.filter((p) => cantidades[p.id]);
  const sinPrecio = elegidos.filter((p) => p[medio] === null);
  // Es una vista previa: el total que vale lo calcula el servidor.
  const total = elegidos.reduce((s, p) => s + (p[medio] ?? 0) * (cantidades[p.id]! / (p.lote ?? 1)), 0);

  if (resultado?.ok) {
    return (
      <div className="caja" role="status">
        <h2>¡Recibimos tu pedido!</h2>
        <p>{resultado.total ? `El total estimado es ${pesos(resultado.total)}. ` : "Te pasamos el presupuesto completo. "}Te escribimos para confirmarlo. Todavía no está reservado.</p>
      </div>
    );
  }
  return (
    <form
      className="formulario"
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const { apellido_2 = "", ...datos } = f;
        const items = elegidos.map((p) => ({ id: p.id, cantidad: cantidades[p.id]! }));
        enviar(async () => {
          try {
            setResultado(await enviarPedido({ ...datos, medio_pago: medio, items }, apellido_2));
          } catch {
            setResultado({ ok: false, error: "No se pudo enviar. Probá de nuevo en un momento." });
          }
        });
      }}
    >
      <label>Cómo vas a pagar
        <select value={medio} onChange={(e) => setMedio(e.target.value as MedioPago)}>
          <option value="transferencia">Transferencia</option><option value="efectivo">Efectivo</option>
        </select>
      </label>
      <ul className="carta">
        {productos.map((p) => (
          <li key={p.id} className="caja">
            <div>
              <strong>{p.nombre}</strong>
              {p.incluye && <p className="tenue">{p.incluye}</p>}
              <p><b>{p[medio] === null ? "Precio a consultar" : pesos(p[medio])}</b>{p.lote && <span className="tenue"> las {p.lote} {p.unidad}</span>}</p>
            </div>
            <input
              type="number" min={0} max={10000} step={p.lote ?? 1} inputMode="numeric" aria-label={`Cantidad de ${p.nombre}`} placeholder="0" value={cantidades[p.id] || ""}
              onChange={(e) => setCantidades({ ...cantidades, [p.id]: Math.max(0, Math.trunc(Number(e.target.value)) || 0) })}
            />
          </li>
        ))}
      </ul>
      <p className="total">Total estimado <b>{pesos(total)}</b>{sinPrecio.length > 0 && <small> más {sinPrecio.map((p) => p.nombre).join(", ")}, a cotizar</small>}</p>
      <Campo etiqueta="Nombre y apellido" name="nombre" autoComplete="name" required minLength={2} />
      <Campo etiqueta="WhatsApp" name="telefono" type="tel" autoComplete="tel" required ayuda="Con código de área, por ejemplo 11 1234-5678" />
      <Campo etiqueta="Mail (opcional)" name="email" type="email" autoComplete="email" />
      <div className="fila">
        <Campo etiqueta="Fecha (opcional)" name="fecha" type="date" />
        <label>Entrega<select name="entrega"><option value="retiro">Retiro en San Telmo</option><option value="envio">Envío a domicilio</option></select></label>
      </div>
      <label>Comentarios<textarea name="comentarios" rows={3} maxLength={1000} /></label>
      <div className="trampa" aria-hidden="true"><input name="apellido_2" tabIndex={-1} autoComplete="off" /></div>
      <p className="tenue">Para reservar se abona el total con 72 horas de anticipación. Si tenés alergias o celiaquía, contanos en los comentarios y te responde una persona.</p>
      {resultado && !resultado.ok && <p className="aviso error" role="alert">{resultado.error}</p>}
      <button disabled={enviando || !elegidos.length}>{enviando ? "Enviando..." : "Enviar pedido"}</button>
    </form>
  );
}
