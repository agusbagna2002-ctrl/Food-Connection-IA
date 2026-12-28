import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { base } from "./servicios";
import { DIAS_SESION, usuarioDeSesion } from "./usuarios";

export const COOKIE = "fc_sesion";

export const opcionesCookie = {
  httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DIAS_SESION * 86_400,
} as const;

/** Va al principio de cada página y de cada acción del panel. */
export const exigirUsuario = cache(async (): Promise<{ nombre: string }> => {
  const token = (await cookies()).get(COOKIE)?.value;
  const usuario = token && (await usuarioDeSesion(base(), token));
  if (!usuario) redirect("/ingresar");
  return usuario;
});
