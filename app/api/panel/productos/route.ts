import { leerCatalogo } from "@/src/catalogo";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

/** Lo que se ofrece hoy, para armar pedidos. */
export async function GET() {
  await exigirUsuario();
  return Response.json(await leerCatalogo(base()));
}
