import { cambiosDe, OBJETOS, type Objeto } from "@/src/cambios";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export async function GET(_: Request, { params }: { params: Promise<{ objeto: string; id: string }> }) {
  await exigirUsuario();
  const { objeto, id } = await params;
  const valido = Object.hasOwn(OBJETOS, objeto) && (objeto === "producto" || /^\d{1,18}$/.test(id));
  return valido ? Response.json(await cambiosDe(base(), objeto as Objeto, id)) : new Response("No existe", { status: 404 });
}
