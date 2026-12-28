"use client";

import type { FilaContacto } from "@/src/panel";
import { Combo } from "./combo";
import { telefonoLegible } from "./formato";

export function BuscarCliente({ onElegir, onNuevo, ...props }: {
  onElegir(c: FilaContacto): void; onNuevo?(): void; etiqueta: string; placeholder: string; autoFocus?: boolean;
}) {
  return (
    <Combo
      {...props}
      buscar={async (q) => {
        const r = await fetch(`/api/panel/clientes?q=${encodeURIComponent(q)}`);
        if (r.redirected) window.location.assign("/ingresar"); // se venció la sesión
        const clientes = (await r.json()) as FilaContacto[];
        return [
          ...clientes.map((c) => ({
            clave: c.id, titulo: c.nombre, detalle: [c.empresa, telefonoLegible(c.telefono), c.email].filter(Boolean).join(" · "), elegir: () => onElegir(c),
          })),
          ...(onNuevo ? [{ clave: "nuevo", titulo: "+ Cargar cliente nuevo", elegir: onNuevo }] : []),
        ];
      }}
    />
  );
}
