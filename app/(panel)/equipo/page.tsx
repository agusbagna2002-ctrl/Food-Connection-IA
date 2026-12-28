import { Campo, Formulario } from "@/componentes/formularios";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";
import { equipo } from "@/src/usuarios";

export default async function Equipo() {
  await exigirUsuario();
  const personas = await equipo(base());
  return (
    <div className="angosto">
      <h1>Equipo</h1>
      <section className="caja">
        <h2>Quiénes pueden entrar</h2>
        <ul className="lista">{personas.map((p) => <li key={p.email}>{p.nombre} <span className="tenue">{p.email}</span></li>)}</ul>
      </section>
      <section className="caja">
        <h2>Agregar a alguien</h2>
        <p className="tenue">La app le arma una contraseña para que se la pases. Si el mail ya estaba, se la cambia y la anterior deja de servir.</p>
        <Formulario accion="agregarPersona" boton="Crear contraseña">
          <Campo etiqueta="Nombre" name="nombre" required />
          <Campo etiqueta="Mail" name="email" type="email" required />
        </Formulario>
      </section>
    </div>
  );
}
