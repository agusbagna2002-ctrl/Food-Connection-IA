"use client";

import { useState } from "react";
import { asociarCliente, crearContacto } from "@/app/acciones";
import { TIPOS } from "./formato";
import { usePanel } from "./panel";
import { Elegir } from "./productos-pedido";

/** `asociar` es el pedido que pasa a este cliente. Con `luego` sigue con un pedido nuevo. */
export function NuevoCliente({ asociar, luego }: { asociar: string | null; luego: string | null }) {
  const { abrir, avisar, hacer } = usePanel();
  const [tipo, setTipo] = useState<string | null>("particular");
  const [guardando, setGuardando] = useState(false);
  return (
    <>
      <header><h2>Nuevo cliente</h2></header>
      <form
        className="formulario"
        onSubmit={async (e) => {
          e.preventDefault();
          const campos = Object.fromEntries(new FormData(e.currentTarget));
          setGuardando(true);
          const r = await hacer(() => crearContacto({ ...campos, tipo }));
          const listo = r && (!asociar || (await hacer(() => asociarCliente(asociar, r.id))));
          setGuardando(false);
          if (!r || !listo) return;
          avisar({ texto: r.nuevo ? "Cliente cargado." : "Ya estaba cargado. Completamos lo que le faltaba." });
          abrir(asociar ? { pedido: asociar } : luego ? { nuevo: "pedido", para: r.id } : { cliente: r.id });
        }}
      >
        <Elegir etiqueta="Es" opciones={TIPOS} valor={tipo} onCambio={setTipo} />
        <label>Nombre<input name="nombre" maxLength={120} autoFocus /></label>
        {tipo === "empresa" && <label>Empresa<input name="empresa" maxLength={120} /></label>}
        <label>Teléfono<input name="telefono" type="tel" /><small>Con código de área, por ejemplo 11 1234-5678</small></label>
        <label>Mail<input name="email" type="email" /></label>
        <label>Notas<textarea name="notas" rows={3} /></label>
        <button disabled={guardando} aria-busy={guardando}>{luego ? "Guardar y cargar el pedido" : "Guardar cliente"}</button>
      </form>
    </>
  );
}
