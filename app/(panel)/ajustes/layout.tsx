import type { ReactNode } from "react";
import { SolapasAjustes } from "@/componentes/navegacion";
import { exigirPagina } from "@/src/sesion";

export default async function Ajustes({ children }: { children: ReactNode }) {
  await exigirPagina("ajustes");
  return (
    <div className="pantalla ajustes">
      <h1>Ajustes</h1>
      <SolapasAjustes />
      {children}
    </div>
  );
}
