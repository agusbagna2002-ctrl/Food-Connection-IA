"use client";

import { useState } from "react";
import { asociarCliente, crearContacto } from "@/app/acciones";
import { TIPOS } from "./formato";
import { FUENTES } from "@/src/fuentes";
import { usePanel } from "./panel";
import { CamposPropios, propiasDe } from "./propiedades";
import { Elegir } from "./productos-pedido";

/** `asociar` es el pedido que pasa a este cliente. Con `luego` sigue con un pedido nuevo. */
export function NuevoCliente({ asociar, luego }: { asociar: string | null; luego: string | null }) {
  const { abrir, avisar, hacer } = usePanel();
  const [tipo, setTipo] = useState<string | null>("particular");
  const [guardando, setGuardando] = useState(false);
  return (
    <>
      <header><h2>Nuevo cliente</h2><p className="tenue">* Obligatorio</p></header>
      <form
        className="formulario"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const campos = { ...Object.fromEntries(f), propiedades: propiasDe(f) };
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
        <div className="fila">
          <label>Nombre *<input name="nombre" maxLength={120} required autoFocus /></label>
          <label>Apellido<input name="apellido" maxLength={120} /></label>
        </div>
        <label>Celular *<input name="telefono" type="tel" required /><small>Con código de área, por ejemplo 11 1234-5678</small></label>
        {tipo === "empresa" && (
          <div className="fila">
            <label>Empresa<input name="empresa" maxLength={120} /></label>
            <label>CUIT/CUIL de la empresa<input name="cuit" inputMode="numeric" maxLength={20} /></label>
          </div>
        )}
        <label>Mail<input name="email" type="email" /></label>
        <div className="fila">
          <label>DNI<input name="dni" inputMode="numeric" maxLength={20} /></label>
          <label>Origen del contacto<input name="fuente" list="fuentes" maxLength={80} placeholder="Elegí o escribí" /></label>
          <datalist id="fuentes">{FUENTES.map((f) => <option key={f} value={f} />)}</datalist>
        </div>
        <label>Notas<textarea name="notas" rows={3} /></label>
        <CamposPropios objeto="cliente" />
        <button disabled={guardando} aria-busy={guardando}>{luego ? "Guardar y cargar el pedido" : "Guardar cliente"}</button>
      </form>
    </>
  );
}
