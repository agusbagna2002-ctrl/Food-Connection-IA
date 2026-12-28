import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { base } from "./servicios";
import { puede, SIN_PERMISO, type Permiso } from "./permisos";
import { DIAS_SESION, usuarioDeSesion, type Usuario } from "./usuarios";

export const COOKIE = "fc_sesion";

export const opcionesCookie = {
  httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DIAS_SESION * 86_400,
} as const;

/** Va al principio de cada página y de cada ruta del panel. Las acciones usan `exigirPermiso`. */
export const exigirUsuario = cache(async (): Promise<Usuario> => {
  const token = (await cookies()).get(COOKIE)?.value;
  const usuario = token && (await usuarioDeSesion(base(), token));
  if (!usuario) redirect("/ingresar");
  return usuario;
});

/** Va al principio de cada acción. Si no puede, devuelve el aviso para mostrarle. */
export async function exigirPermiso(permiso: Permiso): Promise<{ error: string } | (Usuario & { error?: undefined })> {
  const usuario = await exigirUsuario();
  return puede(usuario.rol, permiso) ? usuario : { error: SIN_PERMISO[permiso] };
}

/** Lo mismo para una página entera: a quien no puede lo lleva a Pedidos. */
export async function exigirPagina(permiso: Permiso): Promise<Usuario> {
  const usuario = await exigirUsuario();
  if (!puede(usuario.rol, permiso)) redirect("/");
  return usuario;
}
