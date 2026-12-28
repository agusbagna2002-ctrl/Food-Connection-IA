import { redirect } from "next/navigation";
import { Campo, Formulario } from "@/componentes/formularios";
import { queFalta } from "@/src/preparacion";

export const dynamic = "force-dynamic";

export default async function Preparar() {
  const falta = await queFalta();
  if (!falta) redirect("/ingresar");
  return (
    <main className="angosto">
      <h1>Preparar la app</h1>
      {falta === "base" && (
        <section className="caja">
          <h2>1 de 3: conectar la base de datos</h2>
          <p>En Vercel, abrí este proyecto y entrá en Storage. Creá una base Neon y conectala al proyecto.</p>
          <p>Después, en Deployments, abrí el menú del último y elegí Redeploy. Cuando termine, recargá esta página.</p>
        </section>
      )}
      {falta === "clave" && (
        <section className="caja">
          <h2>2 de 3: cargar la clave inicial</h2>
          <p>La base ya está conectada. En Vercel, entrá en Settings, Environment Variables, y agregá <b>CLAVE_INICIAL</b> con una frase inventada de 12 caracteres o más.</p>
          <p>Después, en Deployments, abrí el menú del último y elegí Redeploy. Cuando termine, recargá esta página.</p>
        </section>
      )}
      {falta === "usuario" && (
        <section className="caja">
          <h2>3 de 3: crear tu usuario</h2>
          <p>Esta página se cierra sola cuando exista el primer usuario.</p>
          <Formulario accion="preparar" boton="Crear mi usuario y entrar">
            <Campo etiqueta="Clave inicial" name="instalacion" type="password" autoComplete="off" ayuda="La que cargaste en Vercel como CLAVE_INICIAL" required />
            <Campo etiqueta="Nombre" name="nombre" autoComplete="name" ayuda="Queda registrado en los pedidos que confirmes" required />
            <Campo etiqueta="Mail" name="email" type="email" autoComplete="username" required />
            <Campo etiqueta="Contraseña nueva" name="clave" type="password" autoComplete="new-password" minLength={10} ayuda="10 caracteres o más" required />
            <Campo etiqueta="Repetir contraseña" name="repetida" type="password" autoComplete="new-password" required />
          </Formulario>
        </section>
      )}
    </main>
  );
}
