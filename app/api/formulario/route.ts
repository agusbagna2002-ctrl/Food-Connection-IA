import { recibirFormulario } from "@/src/formulario";
import { avisos, base } from "@/src/servicios";

export async function POST(pedido: Request) {
  const clave = process.env.FORMULARIO_CLAVE;
  if (!clave) return Response.json({ error: "Falta configurar FORMULARIO_CLAVE" }, { status: 503 });
  return recibirFormulario(pedido, clave, { db: base(), avisos: avisos() });
}
