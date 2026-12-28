import type { ReactNode } from "react";
import Image from "next/image";
import { salir } from "@/app/acciones";
import { Navegacion } from "@/componentes/navegacion";
import { exigirUsuario } from "@/src/sesion";

export const dynamic = "force-dynamic";

export default async function Panel({ children }: { children: ReactNode }) {
  const usuario = await exigirUsuario();
  return (
    <>
      <header className="barra">
        <Image src="/logo-negro.png" alt="Food Connection" width={45} height={60} />
        <Navegacion />
        <form action={salir}><span>{usuario.nombre}</span><button className="enlace">Salir</button></form>
      </header>
      <main>{children}</main>
    </>
  );
}
