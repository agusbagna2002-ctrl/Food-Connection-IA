import { ListaUsuarios } from "@/componentes/lista-usuarios";
import { base } from "@/src/servicios";
import { exigirPagina } from "@/src/sesion";
import { equipo } from "@/src/usuarios";

export default async function Usuarios() {
  const usuario = await exigirPagina("ajustes");
  return <ListaUsuarios personas={await equipo(base())} yo={usuario.id} />;
}
