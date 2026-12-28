import Image from "next/image";
import { redirect } from "next/navigation";
import { Campo, Formulario } from "@/componentes/formularios";
import { queFalta } from "@/src/preparacion";

export const dynamic = "force-dynamic";

export default async function Ingresar() {
  if (await queFalta()) redirect("/preparar");
  return (
    <main className="ingreso">
      <div className="portada"><Image src="/logo-blanco.png" alt="Food Connection" width={150} height={200} priority /></div>
      <section>
        <h1>Hola de nuevo</h1>
        <p>Entrá con tu usuario del equipo.</p>
        <Formulario accion="entrar" boton="Entrar">
          <Campo etiqueta="Mail" name="email" type="email" autoComplete="username" required />
          <Campo etiqueta="Contraseña" name="clave" type="password" autoComplete="current-password" required />
        </Formulario>
      </section>
    </main>
  );
}
