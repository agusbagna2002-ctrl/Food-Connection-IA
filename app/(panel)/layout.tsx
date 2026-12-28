import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import { salir } from "@/app/acciones";
import { ProveedorDefiniciones } from "@/componentes/definiciones";
import { BuscadorGeneral, Navegacion, Tuerca } from "@/componentes/navegacion";
import { ProveedorPanel } from "@/componentes/panel";
import { PanelLateral } from "@/componentes/panel-lateral";
import { definiciones } from "@/src/propiedades-base";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";
import "../panel.css";

export const dynamic = "force-dynamic";

export default async function Panel({ children }: { children: ReactNode }) {
  const usuario = await exigirUsuario();
  return (
    <ProveedorDefiniciones definiciones={await definiciones(base())}><ProveedorPanel rol={usuario.rol}>
      <header className="barra">
        <Image src="/logo-negro.png" alt="Food Connection" width={36} height={48} />
        <Navegacion />
        <BuscadorGeneral />
        <Tuerca />
        <form action={salir}><span>{usuario.nombre}</span><button className="enlace">Salir</button></form>
      </header>
      <main>{children}</main>
      <Suspense><PanelLateral /></Suspense>
    </ProveedorPanel></ProveedorDefiniciones>
  );
}
