import { recibirPedidoExterno } from "@/src/pedido-web";
import { avisos, base } from "@/src/servicios";

export async function POST(pedido: Request) {
  const clave = process.env.FORMULARIO_CLAVE;
  if (!clave) return Response.json({ ok: false, error: "Falta configurar FORMULARIO_CLAVE" }, { status: 503 });
  return recibirPedidoExterno(pedido, clave, { db: base(), avisos: avisos() });
}
