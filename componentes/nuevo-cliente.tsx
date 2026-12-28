"use client";

import { useState } from "react";
import { asociarCliente, crearContacto } from "@/app/acciones";
import { useTextos } from "./definiciones";
import { usePanel } from "./panel";
import { Campos, propiasDe } from "./propiedades";
import { Elegir } from "./productos-pedido";

/** `asociar` es el pedido que pasa a este cliente. Con `luego` sigue con un pedido nuevo. */
export function NuevoCliente({ asociar, luego }: { asociar: string | null; luego: string | null }) {
  const { abrir, avisar, hacer } = usePanel();
  const textos = useTextos("cliente");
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
        <Elegir etiqueta={textos.etiqueta("tipo", "Es")} opciones={textos.opciones("tipo")} valor={tipo} onCambio={setTipo} />
        <Campos objeto="cliente" foco="nombre" elegidos={{ tipo }} sin={tipo === "empresa" ? ["tipo"] : ["tipo", "empresa", "cuit"]} ajustes={{ telefono: { ayuda: "Con código de área, por ejemplo 11 1234-5678" } }} />
        <button disabled={guardando} aria-busy={guardando}>{luego ? "Guardar y cargar el pedido" : "Guardar cliente"}</button>
      </form>
    </>
  );
}
