import { buscarContactos } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

/** Los primeros resultados, para los buscadores. */
export async function GET(pedido: Request) {
  await exigirUsuario();
  const q = new URL(pedido.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  return Response.json((await buscarContactos(base(), q, "", 1)).slice(0, 8));
}
