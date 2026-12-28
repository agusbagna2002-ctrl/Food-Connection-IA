import { ListaProductos } from "@/componentes/lista-productos";
import { hoyEnArgentina } from "@/src/catalogo";
import { rubros, todosLosProductos } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export default async function Productos() {
  await exigirUsuario();
  const db = base();
  const [lista, todos] = await Promise.all([todosLosProductos(db), rubros(db)]);
  return <ListaProductos lista={lista} rubros={todos} hoy={hoyEnArgentina()} />;
}
