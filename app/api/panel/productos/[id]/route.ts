import { rubros, verProducto } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const db = base();
  const producto = await verProducto(db, (await params).id);
  return producto ? Response.json({ producto, rubros: await rubros(db) }) : new Response("No existe", { status: 404 });
}
