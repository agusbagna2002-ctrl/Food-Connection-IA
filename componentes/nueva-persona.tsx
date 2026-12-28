"use client";

import { useState } from "react";
import { agregarPersona } from "@/app/acciones";
import { QUE_HACE, ROLES, type Rol } from "@/src/permisos";
import { usePanel } from "./panel";

export function BotonNuevaPersona() {
  const { abrir } = usePanel();
  return <button onClick={() => abrir({ nuevo: "persona" })}>Agregar persona</button>;
}

export function NuevaPersona() {
  const { avisar, cerrar, hacer } = usePanel();
  const [rol, setRol] = useState<Rol>("data_entry");
  const [guardando, setGuardando] = useState(false);
  const [creada, setCreada] = useState<{ nombre: string; clave: string }>();

  if (creada) {
    return (
      <>
        <header><h2>Contraseña de {creada.nombre}</h2></header>
        <p>Copiala ahora y pasásela. No se vuelve a mostrar.</p>
        <p className="clave">{creada.clave}</p>
        <div className="botones">
          <button onClick={() => navigator.clipboard.writeText(creada.clave).then(
            () => avisar({ texto: "Contraseña copiada." }),
            () => avisar({ texto: "No se pudo copiar. Seleccionala a mano.", error: true }))}>Copiar contraseña</button>
          <button className="secundario" onClick={cerrar}>Listo</button>
        </div>
      </>
    );
  }
  return (
    <>
      <header><h2>Agregar persona</h2><p className="tenue">* Obligatorio</p></header>
      <form
        className="formulario"
        onSubmit={async (e) => {
          e.preventDefault();
          const campos = Object.fromEntries(new FormData(e.currentTarget));
          setGuardando(true);
          const r = await hacer(() => agregarPersona(campos));
          setGuardando(false);
          if (r) setCreada({ nombre: String(campos.nombre), clave: r.clave });
        }}
      >
        <label>Nombre *<input name="nombre" required autoFocus /></label>
        <label>Mail *<input name="email" type="email" required /></label>
        <label>Permiso *
          <select name="rol" value={rol} onChange={(e) => setRol(e.target.value as Rol)}>{Object.entries(ROLES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          <small>{QUE_HACE[rol]}</small>
        </label>
        <p className="tenue">La app le arma una contraseña para que se la pases. Si el mail ya estaba, le cambia la contraseña y conserva el permiso que tenía.</p>
        <button disabled={guardando} aria-busy={guardando}>Crear contraseña</button>
      </form>
    </>
  );
}
