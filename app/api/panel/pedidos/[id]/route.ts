import { verConsulta } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await exigirUsuario();
  const { id } = await params;
  const pedido = /^\d{1,18}$/.test(id) ? await verConsulta(base(), id) : undefined;
  return pedido ? Response.json(pedido) : new Response("No existe", { status: 404 });
}
