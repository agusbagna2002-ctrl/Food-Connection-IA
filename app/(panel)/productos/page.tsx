import { ListaProductos } from "@/componentes/lista-productos";
import { hoyEnArgentina } from "@/src/catalogo";
import { propiedadesDe } from "@/src/propiedades-base";
import { rubros, todosLosProductos } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export default async function Productos() {
  await exigirUsuario();
  const db = base();
  const [lista, todos, propiedades] = await Promise.all([todosLosProductos(db), rubros(db), propiedadesDe(db, "producto")]);
  return <ListaProductos lista={lista} rubros={todos} propiedades={propiedades} hoy={hoyEnArgentina()} />;
}
