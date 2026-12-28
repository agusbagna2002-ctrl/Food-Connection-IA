import { BotonNuevaPersona } from "@/componentes/nueva-persona";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";
import { equipo } from "@/src/usuarios";

export default async function Equipo() {
  await exigirUsuario();
  const personas = await equipo(base());
  return (
    <div className="pantalla">
      <div className="titulo">
        <div><h1>Equipo</h1><p className="tenue">Quiénes pueden entrar a la app.</p></div>
        <BotonNuevaPersona />
      </div>
      <ul className="personas">{personas.map((p) => <li key={p.email}><b>{p.nombre}</b><span className="tenue">{p.email}</span></li>)}</ul>
    </div>
  );
}
