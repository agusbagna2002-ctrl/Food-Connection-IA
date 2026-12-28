"use client";

import { useState } from "react";
import { borrarProducto, cambiarProducto, crearProducto } from "@/app/acciones";
import type { FilaProducto } from "@/src/panel";
import { pesos } from "./formato";
import { Historial } from "./historial";
import { usePanel } from "./panel";
import { Campos, DatosFicha, propiasDe } from "./propiedades";
import { Espera, useTraer } from "./panel-lateral";

const mismos = (rubros: string[]) => Object.fromEntries(rubros.map((r) => [r, r]));

export function useBorrarProducto() {
  const { preguntar, hacer, avisar, cerrar } = usePanel();
  return (p: Pick<FilaProducto, "id" | "nombre" | "rubro">, estabaAbierto = false) => preguntar({
    titulo: `¿Eliminar "${p.nombre}"?`, boton: "Sí, eliminar producto",
    texto: `Estás por borrar este producto de ${p.rubro}. La IA deja de ofrecerlo y no se puede deshacer. Los pedidos que ya lo tienen no cambian. Si es por un tiempo, abrilo y poné "No se ofrece".`,
    accion: async () => {
      if (!(await hacer(() => borrarProducto(p.id)))) return false;
      if (estabaAbierto) cerrar();
      avisar({ texto: "Producto eliminado." });
      return true;
    },
  });
}

export function FichaProducto({ id }: { id: string }) {
  const { datos, falta } = useTraer<{ producto: FilaProducto; rubros: string[] }>(`/api/panel/productos/${encodeURIComponent(id)}`);
  const borrar = useBorrarProducto();
  const { puede } = usePanel();
  if (!datos) return <Espera falta={falta} />;
  const { producto: p, rubros } = datos;
  const guardar = (campo: string) => (valor: string) => cambiarProducto(id, campo, valor);
  return (
    <>
      <header>
        <p className="tenue">{p.rubro}</p>
        <h2>{p.nombre}</h2>
      </header>
      <DatosFicha
        objeto="producto" id={id} valores={p.propiedades}
        datos={{
          ...Object.fromEntries((["transferencia", "efectivo", "nombre", "incluye", "personas", "hasta", "lote", "unidad"] as const).map((n) => [n, { valor: p[n], guardar: guardar(n) }])),
          rubro: { valor: p.rubro, opciones: mismos(rubros), guardar: guardar("rubro") },
          activo: { valor: p.activo ? "si" : "no", guardar: guardar("activo") },
        }}
        nota={{ de: "transferencia", texto: (
          <>
            {p.efectivo === null && p.transferencia === null && <p className="tenue">Sin precio, la IA no lo cotiza y pasa la charla a una persona.</p>}
            {p.lote && <p className="tenue">El precio es por {p.lote} {p.unidad ?? "unidades"}{p.transferencia !== null && `: ${pesos(Math.round(p.transferencia / p.lote))} cada una por transferencia`}.</p>}
          </>
        ) }}
      />
      <section>
        <h3>Historial de cambios</h3>
        <Historial objeto="producto" id={id} />
      </section>
      {puede("borrar") && <button className="enlace borrar" onClick={() => borrar(p, true)}>Eliminar producto</button>}
    </>
  );
}

export function NuevoProducto({ rubro }: { rubro: string | null }) {
  const { abrir, avisar, hacer } = usePanel();
  const { datos: rubros, falta } = useTraer<string[]>("/api/panel/rubros");
  const [guardando, setGuardando] = useState(false);
  if (!rubros) return <Espera falta={falta} />;
  return (
    <>
      <header><h2>Nuevo producto</h2><p className="tenue">* Obligatorio</p></header>
      <form
        className="formulario"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const campos = { ...Object.fromEntries(f), propiedades: propiasDe(f) };
          setGuardando(true);
          const r = await hacer(() => crearProducto(campos));
          setGuardando(false);
          if (!r) return;
          avisar({ texto: "Producto agregado. La IA ya lo puede ofrecer." });
          abrir({ producto: r.id });
        }}
      >
        <Campos
          objeto="producto" foco="nombre"
          ajustes={{
            rubro: { opciones: mismos(rubros), valor: rubro && rubros.includes(rubro) ? rubro : "" },
            efectivo: { ayuda: "Ya con el descuento" }, lote: { ayuda: "Si es 20, el precio es por las 20" },
          }}
        />
        <button disabled={guardando} aria-busy={guardando}>Agregar producto</button>
      </form>
    </>
  );
}
