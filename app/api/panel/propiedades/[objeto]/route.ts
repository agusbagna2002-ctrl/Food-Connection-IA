import { OBJETOS, type Objeto } from "@/src/cambios";
import { propiedadesDe } from "@/src/propiedades-base";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

/** Con las archivadas, para que el historial las siga nombrando. */
export async function GET(_: Request, { params }: { params: Promise<{ objeto: string }> }) {
  await exigirUsuario();
  const { objeto } = await params;
  return Object.hasOwn(OBJETOS, objeto) ? Response.json(await propiedadesDe(base(), objeto as Objeto, true)) : new Response("No existe", { status: 404 });
}
