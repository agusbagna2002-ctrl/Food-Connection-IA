import { z } from "zod";
import { Tablero } from "@/componentes/tablero";
import { hoyEnArgentina } from "@/src/catalogo";
import { propiedadesDe } from "@/src/propiedades-base";
import { tablero } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

const fecha = (v: unknown) => z.iso.date().safeParse(v).data;

export default async function Pedidos({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirUsuario();
  const q = await searchParams;
  const [desde, hasta] = [fecha(q.desde), fecha(q.hasta)];
  const [consultas, propiedades] = await Promise.all([tablero(base(), desde, hasta), propiedadesDe(base(), "pedido")]);
  return <Tablero consultas={consultas} propiedades={propiedades} hoy={hoyEnArgentina()} desde={desde} hasta={hasta} />;
}
