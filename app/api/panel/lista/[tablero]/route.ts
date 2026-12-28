import { leerOperacion, leerVentas } from "@/src/metricas-base";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

/** La lista de pedidos que forma un número de los tableros, con los mismos filtros de la página. */
export async function GET(pedido: Request, { params }: { params: Promise<{ tablero: string }> }) {
  await exigirUsuario();
  const { tablero } = await params;
  const q = new URL(pedido.url).searchParams;
  const leer = { ventas: leerVentas, operacion: leerOperacion }[tablero];
  const cifra = leer && (await leer(base(), q)).cifras.get(q.get("lista") ?? "");
  return cifra ? Response.json(cifra) : Response.json({ error: "No existe" }, { status: 404 });
}
