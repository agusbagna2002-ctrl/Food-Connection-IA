"use client";

import { useState } from "react";
import { cambiarPermiso, quitarPersona } from "@/app/acciones";
import { QUE_HACE, ROLES, type Rol } from "@/src/permisos";
import type { Persona } from "@/src/usuarios";
import { BotonNuevaPersona } from "./nueva-persona";
import { usePanel } from "./panel";

export function ListaUsuarios({ personas, yo }: { personas: Persona[]; yo: string }) {
  return (
    <>
      <div className="titulo">
        <div><h2>Usuarios</h2><p className="tenue">Quiénes pueden entrar a la app y qué puede hacer cada uno.</p></div>
        <BotonNuevaPersona />
      </div>
      <dl className="permisos">{(Object.entries(ROLES) as [Rol, string][]).map(([r, n]) => <div key={r}><dt>{n}</dt><dd>{QUE_HACE[r]}</dd></div>)}</dl>
      <ul className="personas">{personas.map((p) => <Fila key={p.id} p={p} yo={p.id === yo} />)}</ul>
    </>
  );
}

function Fila({ p, yo }: { p: Persona; yo: boolean }) {
  const { avisar, hacer, preguntar } = usePanel();
  const [guardando, setGuardando] = useState(false);
  const guardar = async (rol: Rol) => {
    setGuardando(true);
    const r = await hacer(() => cambiarPermiso(p.id, rol));
    setGuardando(false);
    if (r) avisar({ texto: `${p.nombre} ahora es ${ROLES[rol]}.` });
    return Boolean(r);
  };
  const elegir = (rol: Rol) => {
    if (!yo) return void guardar(rol);
    preguntar({ titulo: "¿Cambiar tu propio permiso?", boton: "Sí, cambiarlo", texto: `Pasás a ser ${ROLES[rol]} y dejás de ver Ajustes. Para volver atrás te lo tiene que cambiar otro administrador.`, accion: () => guardar(rol) });
  };
  const quitar = () => preguntar({
    titulo: `¿Quitarle el acceso a ${p.nombre}?`, boton: "Sí, quitar acceso",
    texto: `${yo ? "Es tu propio usuario: vas a salir de la app. " : ""}Ya no va a poder entrar. Lo que cargó queda, con su nombre en el historial.`,
    accion: async () => {
      if (!(await hacer(() => quitarPersona(p.id)))) return false;
      avisar({ texto: `${p.nombre} ya no puede entrar.` });
      return true;
    },
  });
  return (
    <li>
      <div><b>{p.nombre}</b>{yo && <em className="chip">Vos</em>}<small className="tenue">{p.email}</small></div>
      <select aria-label={`Permiso de ${p.nombre}`} value={p.rol} disabled={guardando} aria-busy={guardando} onChange={(e) => elegir(e.target.value as Rol)}>
        {Object.entries(ROLES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
      <button className="enlace" aria-label={`Quitar acceso a ${p.nombre}`} onClick={quitar}>Quitar acceso</button>
    </li>
  );
}
