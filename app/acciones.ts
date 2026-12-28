"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearConsulta } from "@/src/base";
import { guardarContacto, importarContactos, leerArchivo, type Importacion } from "@/src/contactos";
import { CATEGORIAS, NOMBRES, REPARTO, type Responsable } from "@/src/derivacion";
import { cambiarEstado, ESTADOS, type Estado } from "@/src/panel";
import { recibirPedidoWeb, type ResultadoWeb } from "@/src/pedido-web";
import { avisos, base } from "@/src/servicios";
import { COOKIE, exigirUsuario, opcionesCookie } from "@/src/sesion";
import { normalizarTelefono } from "@/src/telefono";
import { preparar as prepararApp } from "@/src/preparacion";
import { agregarAlEquipo, cerrarSesion, ingresar } from "@/src/usuarios";

export type Aviso = { error?: string; ok?: string } | undefined;

const vacioEsNada = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const texto = (max: number) => z.preprocess(vacioEsNada, z.string().trim().max(max).nullable());
const entero = z.preprocess(
  (v) => (typeof v === "string" ? (v.trim() === "" ? null : Number(v.replace(/[$.\s]/g, ""))) : v),
  z.number({ error: "Hay un número mal escrito. Usá solo números enteros." }).int().nonnegative().max(2_000_000_000).nullable());
const fecha = z.preprocess(vacioEsNada, z.iso.date().nullable());
const id = z.string().regex(/^\d+$/);

const primerError = (e: z.ZodError) => e.issues[0]?.message ?? "Revisá los datos.";
const repetido = (e: unknown) => (e as { code?: string }).code === "23505";

export async function entrar(_: Aviso, f: FormData): Promise<Aviso> {
  const token = await ingresar(base(), String(f.get("email") ?? "").trim(), String(f.get("clave") ?? "").slice(0, 200));
  if (!token) return { error: "El mail o la contraseña no coinciden. Después de varios intentos se bloquea 15 minutos." };
  return iniciarSesion(token);
}

async function iniciarSesion(token: string): Promise<never> {
  (await cookies()).set(COOKIE, token, opcionesCookie);
  redirect("/");
}

const Persona = z.object({
  nombre: z.string().trim().min(1, "Falta el nombre.").max(120), email: z.string().trim().max(200).pipe(z.email("Ese mail no parece válido.")),
});

/** Pública, pero solo sirve con la clave de Vercel y mientras no haya ningún usuario. */
export async function preparar(_: Aviso, f: FormData): Promise<Aviso> {
  const r = Persona.extend({ clave: z.string().min(10, "La contraseña necesita al menos 10 caracteres.").max(200), instalacion: z.string().max(200) })
    .safeParse(Object.fromEntries(f));
  if (!r.success) return { error: primerError(r.error) };
  if (r.data.clave !== f.get("repetida")) return { error: "Las dos contraseñas no son iguales." };
  const error = await prepararApp(r.data);
  if (error) return { error };
  return iniciarSesion((await ingresar(base(), r.data.email, r.data.clave))!);
}

export async function agregarPersona(_: Aviso, f: FormData): Promise<Aviso> {
  await exigirUsuario();
  const r = Persona.safeParse(Object.fromEntries(f));
  if (!r.success) return { error: primerError(r.error) };
  const clave = await agregarAlEquipo(base(), r.data.email, r.data.nombre);
  revalidatePath("/equipo");
  return { ok: `Listo. La contraseña de ${r.data.nombre} es ${clave} . Copiala ahora: no se vuelve a mostrar.` };
}

export async function salir() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await cerrarSesion(base(), token);
  jar.delete(COOKIE);
  redirect("/ingresar");
}

// ---- Contactos ----

const Contacto = z.object({
  nombre: texto(120), telefono: texto(40), email: z.preprocess(vacioEsNada, z.email("Ese mail no parece válido.").max(200).toLowerCase().nullable()),
  empresa: texto(120), notas: texto(4000),
});

function leerContacto(f: FormData) {
  const r = Contacto.safeParse(Object.fromEntries(f));
  if (!r.success) return { error: primerError(r.error) };
  const telefono = r.data.telefono && normalizarTelefono(r.data.telefono);
  if (telefono === undefined) return { error: "Revisá el teléfono: va con código de área, por ejemplo 11 1234-5678." };
  return { datos: { ...r.data, telefono: telefono || null } };
}

export async function crearContacto(_: Aviso, f: FormData): Promise<Aviso> {
  await exigirUsuario();
  const { datos, error } = leerContacto(f);
  if (!datos) return { error };
  if (!datos.telefono && !datos.email) return { error: "Cargá al menos un teléfono o un mail." };
  const limpio = Object.fromEntries(Object.entries(datos).map(([k, v]) => [k, v ?? undefined]));
  const r = await guardarContacto(base(), limpio, "manual");
  redirect(`/contactos/${r.id}${r.nuevo ? "" : "?existia=1"}`);
}

export async function editarContacto(_: Aviso, f: FormData): Promise<Aviso> {
  await exigirUsuario();
  const contacto = id.parse(f.get("id"));
  const { datos, error } = leerContacto(f);
  if (!datos) return { error };
  try {
    await base().query("update contactos set nombre = $2, telefono = $3, email = $4, empresa = $5, notas = $6 where id = $1",
      [contacto, datos.nombre, datos.telefono, datos.email, datos.empresa, datos.notas]);
  } catch (e) {
    if (repetido(e)) return { error: "Ya hay otro contacto con ese teléfono o ese mail." };
    throw e;
  }
  revalidatePath(`/contactos/${contacto}`);
  return { ok: "Guardado." };
}

export async function borrarContacto(f: FormData) {
  await exigirUsuario();
  await base().query("delete from contactos where id = $1", [id.parse(f.get("id"))]);
  redirect("/contactos");
}

export async function pausar(f: FormData) {
  await exigirUsuario();
  const contacto = id.parse(f.get("id"));
  await base().query(
    "update contactos set pausado_hasta = case when $2 then 'infinity'::timestamptz end, derivado_a = null where id = $1",
    [contacto, f.get("pausar") === "si"]);
  revalidatePath(`/contactos/${contacto}`);
}

export async function importar(_: { error?: string; resultado?: Importacion } | undefined, f: FormData) {
  await exigirUsuario();
  const archivo = f.get("archivo");
  if (!(archivo instanceof File) || !archivo.size) return { error: "Elegí un archivo." };
  if (!/\.(csv|txt)$/i.test(archivo.name)) return { error: "Tiene que ser un CSV. En Excel o Google Sheets: Archivo, Descargar, CSV." };
  try {
    const resultado = await importarContactos(base(), leerArchivo(new Uint8Array(await archivo.arrayBuffer())));
    revalidatePath("/contactos");
    return { resultado };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo leer el archivo." };
  }
}

// ---- Consultas y pedidos ----

export async function moverConsulta(f: FormData) {
  const usuario = await exigirUsuario();
  const estado = z.enum(Object.keys(ESTADOS) as [Estado, ...Estado[]]).parse(f.get("estado"));
  await cambiarEstado(base(), id.parse(f.get("id")), estado, usuario.nombre);
  revalidatePath("/", "layout");
}

const responsables = Object.keys(NOMBRES) as [Responsable, ...Responsable[]];

export async function nuevaConsulta(_: Aviso, f: FormData): Promise<Aviso> {
  await exigirUsuario();
  const r = z.object({
    contacto: id, categoria: z.enum(CATEGORIAS), resumen: z.string().trim().min(1, "Escribí qué necesita.").max(4000),
    fecha_evento: fecha, personas: entero, total: entero,
  }).safeParse(Object.fromEntries(f));
  if (!r.success) return { error: primerError(r.error) };
  await crearConsulta(base(), { ...r.data, responsable: REPARTO[r.data.categoria], origen: "manual" });
  revalidatePath("/", "layout");
  return { ok: "Consulta cargada." };
}

export async function editarConsulta(_: Aviso, f: FormData): Promise<Aviso> {
  await exigirUsuario();
  const r = z.object({
    id, categoria: z.enum(CATEGORIAS), responsable: z.enum(responsables), resumen: z.string().trim().min(1, "El detalle no puede quedar vacío.").max(4000),
    fecha_evento: fecha, personas: entero, total: entero,
    entrega: z.preprocess(vacioEsNada, z.enum(["retiro", "envio"]).nullable()), horario: texto(60), direccion: texto(300), costo_envio: entero,
  }).safeParse(Object.fromEntries(f));
  if (!r.success) return { error: primerError(r.error) };
  const d = r.data;
  await base().query(
    `update consultas set categoria = $2, responsable = $3, resumen = $4, fecha_evento = $5::date, personas = $6, total = $7,
       entrega = $8, horario = $9, direccion = $10, costo_envio = $11, actualizado = now() where id = $1`,
    [d.id, d.categoria, d.responsable, d.resumen, d.fecha_evento, d.personas, d.total,
      d.entrega, d.horario, d.direccion, d.costo_envio]);
  revalidatePath("/", "layout");
  return { ok: "Guardado." };
}

// ---- Productos ----

export async function guardarProducto(_: Aviso, f: FormData): Promise<Aviso> {
  await exigirUsuario();
  const r = z.object({
    id: texto(100), nombre: z.string().trim().min(1, "Falta el nombre.").max(200), incluye: texto(2000), unidad: texto(100),
    personas: entero, lote: entero, efectivo: entero, transferencia: entero, hasta: fecha, rubro: texto(60),
  }).safeParse(Object.fromEntries(f));
  if (!r.success) return { error: primerError(r.error) };
  const d = r.data;
  const nada = (n: number | null) => n || null; // un precio o mínimo en 0 es "sin cargar"
  const valores = [d.nombre, d.incluye, d.unidad, nada(d.personas), nada(d.lote), nada(d.efectivo), nada(d.transferencia), d.hasta, f.get("activo") === "on", d.rubro ?? "Otros"];
  if (d.id) {
    await base().query(
      `update productos set nombre = $1, incluye = $2, unidad = $3, personas = $4, lote = $5, efectivo = $6, transferencia = $7, hasta = $8::date, activo = $9, rubro = $10 where id = $11`,
      [...valores, d.id]);
  } else {
    const nuevoId = `${d.nombre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}-${Date.now().toString(36)}`;
    await base().query(
      `insert into productos (nombre, incluye, unidad, personas, lote, efectivo, transferencia, hasta, activo, rubro, id) values ($1, $2, $3, $4, $5, $6, $7, $8::date, $9, $10, $11)`,
      [...valores, nuevoId]);
  }
  revalidatePath("/productos");
  return { ok: "Guardado. La IA ya usa estos datos." };
}

// ---- Página pública de pedidos ----

export async function enviarPedido(datos: unknown, trampa: string): Promise<ResultadoWeb> {
  if (process.env.PAGINA_PEDIDOS !== "si") return { ok: false, error: "Esta página no está activa." };
  if (trampa) return { ok: true, total: null }; // campo invisible: solo lo completa un robot
  return recibirPedidoWeb(datos, { db: base(), avisos: avisos() });
}
