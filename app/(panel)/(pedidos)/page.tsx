import { z } from "zod";
import { Tablero } from "@/componentes/tablero";
import { hoyEnArgentina } from "@/src/catalogo";
import { tablero } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

const fecha = (v: unknown) => z.iso.date().safeParse(v).data;

export default async function Pedidos({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirUsuario();
  const q = await searchParams;
  const [desde, hasta] = [fecha(q.desde), fecha(q.hasta)];
  return <Tablero consultas={await tablero(base(), desde, hasta)} hoy={hoyEnArgentina()} desde={desde} hasta={hasta} />;
}
