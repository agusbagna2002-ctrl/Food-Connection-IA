import { ListaPropiedades } from "@/componentes/lista-propiedades";
import { OBJETOS, type Objeto } from "@/src/cambios";
import { propiedadesDe } from "@/src/propiedades-base";
import { base } from "@/src/servicios";
import { exigirPagina } from "@/src/sesion";

export default async function Propiedades({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await exigirPagina("ajustes");
  const { de = "" } = await searchParams;
  const objeto = Object.hasOwn(OBJETOS, de) ? (de as Objeto) : "cliente";
  return <ListaPropiedades key={objeto} objeto={objeto} lista={await propiedadesDe(base(), objeto, true)} />;
}
