import { rubros } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export async function GET() {
  await exigirUsuario();
  return Response.json(await rubros(base()));
}
