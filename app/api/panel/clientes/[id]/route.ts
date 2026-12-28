import { historial } from "@/src/base";
import { consultasDe, historia, verFicha } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const db = base();
  const ficha = /^\d{1,18}$/.test(id) ? await verFicha(db, id) : undefined;
  if (!ficha) return new Response("No existe", { status: 404 });
  const [pedidos, hechos, charla] = await Promise.all([consultasDe(db, id), historia(db, id), historial(db, id)]);
  return Response.json({ ficha, pedidos, hechos, charla });
}
