"use client";

import { useState } from "react";
import { borrarProducto, cambiarProducto, crearProducto } from "@/app/acciones";
import type { FilaProducto } from "@/src/panel";
import { Dato } from "./dato";
import { pesos } from "./formato";
import { Historial } from "./historial";
import { usePanel } from "./panel";
import { CamposPropios, DatosPropios, propiasDe } from "./propiedades";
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
      <section>
        <h3>Precios</h3>
        <div className="datos">
          <Dato etiqueta="Transferencia ($)" tipo="numero" valor={p.transferencia} guardar={guardar("transferencia")} />
          <Dato etiqueta="Efectivo ($)" tipo="numero" valor={p.efectivo} guardar={guardar("efectivo")} />
        </div>
        {p.efectivo === null && p.transferencia === null && <p className="tenue">Sin precio, la IA no lo cotiza y pasa la charla a una persona.</p>}
        {p.lote && <p className="tenue">El precio es por {p.lote} {p.unidad ?? "unidades"}{p.transferencia !== null && `: ${pesos(Math.round(p.transferencia / p.lote))} cada una por transferencia`}.</p>}
      </section>
      <section>
        <h3>Datos</h3>
        <Dato etiqueta="Nombre" obligatorio valor={p.nombre} guardar={guardar("nombre")} />
        <Dato etiqueta="Qué incluye o de qué se trata" tipo="largo" valor={p.incluye} guardar={guardar("incluye")} />
        <div className="datos">
          <Dato etiqueta="Rubro" obligatorio opciones={mismos(rubros)} valor={p.rubro} guardar={guardar("rubro")} />
          <Dato etiqueta="Estado" opciones={{ si: "Se ofrece", no: "No se ofrece" }} valor={p.activo ? "si" : "no"} guardar={guardar("activo")} />
          <Dato etiqueta="Para cuántas personas" tipo="numero" valor={p.personas} guardar={guardar("personas")} />
          <Dato etiqueta="Vigente hasta" tipo="fecha" valor={p.hasta} guardar={guardar("hasta")} />
          <Dato etiqueta="Se vende de a" tipo="numero" valor={p.lote} guardar={guardar("lote")} />
          <Dato etiqueta="Unidad" valor={p.unidad} guardar={guardar("unidad")} />
        </div>
      </section>
      <DatosPropios objeto="producto" id={id} valores={p.propiedades} />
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
        <label>Nombre *<input name="nombre" maxLength={200} required autoFocus /></label>
        <label>Rubro *
          <select name="rubro" defaultValue={rubro && rubros.includes(rubro) ? rubro : ""} required>
            <option value="" disabled>Elegir</option>
            {rubros.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <label>Qué incluye o de qué se trata<textarea name="incluye" rows={3} maxLength={2000} /></label>
        <div className="fila">
          <label>Transferencia ($)<input name="transferencia" inputMode="numeric" /></label>
          <label>Efectivo ($)<input name="efectivo" inputMode="numeric" /><small>Ya con el descuento</small></label>
        </div>
        <div className="fila">
          <label>Para cuántas personas<input name="personas" inputMode="numeric" /></label>
          <label>Vigente hasta<input name="hasta" type="date" /></label>
        </div>
        <div className="fila">
          <label>Se vende de a<input name="lote" inputMode="numeric" /><small>Si es 20, el precio es por las 20</small></label>
          <label>Unidad<input name="unidad" maxLength={100} /></label>
        </div>
        <CamposPropios objeto="producto" />
        <button disabled={guardando} aria-busy={guardando}>Agregar producto</button>
      </form>
    </>
  );
}
