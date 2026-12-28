"use client";

import { useState } from "react";
import { agregarPersona } from "@/app/acciones";
import { usePanel } from "./panel";

export function BotonNuevaPersona() {
  const { abrir } = usePanel();
  return <button onClick={() => abrir({ nuevo: "persona" })}>Agregar persona</button>;
}

export function NuevaPersona() {
  const { avisar, cerrar, hacer } = usePanel();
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
        <p className="tenue">La app le arma una contraseña para que se la pases. Si el mail ya estaba, se la cambia y la anterior deja de servir.</p>
        <button disabled={guardando} aria-busy={guardando}>Crear contraseña</button>
      </form>
    </>
  );
}
