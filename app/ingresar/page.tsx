import Image from "next/image";
import { Campo, Formulario } from "@/componentes/formularios";

export default function Ingresar() {
  return (
    <main className="ingreso">
      <Image src="/logo.png" alt="" width={84} height={84} />
      <h1>Food Connection</h1>
      <p>Entrá con tu usuario del equipo.</p>
      <Formulario accion="entrar" boton="Entrar">
        <Campo etiqueta="Mail" name="email" type="email" autoComplete="username" required />
        <Campo etiqueta="Contraseña" name="clave" type="password" autoComplete="current-password" required />
      </Formulario>
    </main>
  );
}
