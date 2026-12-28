"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearConsulta, type Pedido } from "@/src/base";
import { guardarContacto, importarContactos, leerArchivo, type Importacion } from "@/src/contactos";
import { CATEGORIAS, NOMBRES, REPARTO, type Responsable } from "@/src/derivacion";
import { anotar, borrarConsulta, cambiarCliente, cambiarEstado, deshacerMovimiento } from "@/src/panel";
import { ESTADOS, type Estado } from "@/src/estados";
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

// ---- Clientes ----

export type Respuesta<T = object> = { error: string } | ({ error?: undefined } & T);
const refrescar = () => revalidatePath("/", "layout");
const TELEFONO = "Revisá el teléfono: va con código de área, por ejemplo 11 1234-5678.";
const tipo = z.preprocess(vacioEsNada, z.enum(["particular", "empresa"]).nullable());

// Cada campo se guarda solo, al salir de él. El teléfono queda siempre escrito igual.
const Contacto = z.object({
  nombre: texto(120),
  telefono: texto(40).transform((t, ctx) => {
    const n = t && normalizarTelefono(t);
    if (n === undefined) ctx.addIssue({ code: "custom", message: TELEFONO });
    return n || null;
  }),
  email: z.preprocess(vacioEsNada, z.email("Ese mail no parece válido.").max(200).toLowerCase().nullable()),
  empresa: texto(120), notas: texto(4000), tipo,
});

export async function crearContacto(datos: unknown): Promise<Respuesta<{ id: string; nuevo: boolean }>> {
  await exigirUsuario();
  const r = Contacto.partial().safeParse(datos);
  if (!r.success) return { error: primerError(r.error) };
  if (!r.data.telefono && !r.data.email) return { error: "Cargá al menos un teléfono o un mail." };
  const limpio = Object.fromEntries(Object.entries(r.data).map(([k, v]) => [k, v ?? undefined]));
  const guardado = await guardarContacto(base(), limpio, "manual");
  refrescar();
  return guardado;
}

export async function cambiarContacto(contacto: string, campo: string, valor: string): Promise<Respuesta> {
  await exigirUsuario();
  const r = campoDe(Contacto, campo, valor);
  if ("error" in r) return { error: r.error! };
  try {
    await base().query(`update contactos set ${campo} = $2 where id = $1`, [id.parse(contacto), r.valor]);
  } catch (e) {
    if (repetido(e)) return { error: "Ya hay otro cliente con ese dato." };
    throw e;
  }
  refrescar();
  return {};
}

/** Valida un solo campo. Que el nombre exista en el esquema es lo que permite usarlo como columna. */
function campoDe(esquema: z.ZodObject, campo: string, valor: string): { error: string } | { valor: unknown } {
  if (!Object.hasOwn(esquema.shape, campo)) return { error: "Ese dato no se puede cambiar." };
  const r = (esquema.shape[campo] as z.ZodType).safeParse(valor);
  return r.success ? { valor: r.data } : { error: primerError(r.error) };
}

export async function borrarContacto(contacto: string): Promise<Respuesta> {
  await exigirUsuario();
  await base().query("delete from contactos where id = $1", [id.parse(contacto)]);
  refrescar();
  return {};
}

export async function pausar(contacto: string, pausada: boolean): Promise<Respuesta> {
  await exigirUsuario();
  await base().query(
    "update contactos set pausado_hasta = case when $2 then 'infinity'::timestamptz end, derivado_a = null where id = $1",
    [id.parse(contacto), pausada]);
  return {};
}

export async function agregarNota(contacto: string, nota: string): Promise<Respuesta> {
  const usuario = await exigirUsuario();
  const r = z.string().trim().min(1, "La nota está vacía.").max(4000).safeParse(nota);
  if (!r.success) return { error: primerError(r.error) };
  await anotar(base(), { contacto: id.parse(contacto), tipo: "nota", autor: usuario.nombre, texto: r.data });
  return {};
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

export async function moverConsulta(consulta: string, estado: string): Promise<Respuesta<{ movimiento?: string }>> {
  const usuario = await exigirUsuario();
  const nuevo = z.enum(Object.keys(ESTADOS) as [Estado, ...Estado[]]).parse(estado);
  const movimiento = await cambiarEstado(base(), id.parse(consulta), nuevo, usuario.nombre);
  refrescar();
  return { movimiento };
}

export async function deshacer(movimiento: string): Promise<Respuesta> {
  await exigirUsuario();
  const listo = await deshacerMovimiento(base(), id.parse(movimiento));
  refrescar();
  return listo ? {} : { error: "No se pudo deshacer: el pedido cambió después." };
}

const Productos = z.object({
  medio_pago: z.enum(["efectivo", "transferencia"]),
  lineas: z.array(z.object({
    id: z.string().min(1).max(100), nombre: z.string().trim().min(1, "Falta el nombre de un producto.").max(200),
    cantidad: z.number().int("La cantidad va en números enteros.").positive("La cantidad tiene que ser mayor a cero.").max(100_000),
    precio: z.number().int().nonnegative().max(1_000_000_000), lote: z.number().int().positive().max(100_000),
  })).max(100),
});

/** El precio lo decide quien carga el pedido, que puede cambiar el del catálogo. La cuenta la hace siempre el servidor. */
function armarPedido(d: z.infer<typeof Productos>): Pedido | undefined {
  const detalle = d.lineas.map(({ lote, ...l }) => ({ ...l, subtotal: Math.round((l.precio * l.cantidad) / lote) }));
  return detalle.length ? { medio_pago: d.medio_pago, detalle, total: detalle.reduce((s, l) => s + l.subtotal, 0) } : undefined;
}
const MUY_ALTO = "El total es demasiado alto. Revisá cantidades y precios.";
const TOPE = 2_000_000_000;

const responsables = Object.keys(NOMBRES) as [Responsable, ...Responsable[]];
const Consulta = z.object({
  categoria: z.enum(CATEGORIAS), responsable: z.enum(responsables), tipo, resumen: z.string().trim().max(4000),
  fecha_evento: fecha, personas: entero, total: entero,
  entrega: z.preprocess(vacioEsNada, z.enum(["retiro", "envio"]).nullable()), horario: texto(60), direccion: texto(300), costo_envio: entero,
});

export async function crearPedido(datos: unknown): Promise<Respuesta<{ id: string }>> {
  await exigirUsuario();
  const r = Consulta.partial().required({ categoria: true, resumen: true }).extend({ contacto: id, productos: Productos }).safeParse(datos);
  if (!r.success) return { error: primerError(r.error) };
  const { productos, total, ...d } = r.data;
  const pedido = armarPedido(productos);
  if (!d.resumen && !pedido) return { error: "Elegí algún producto o escribí qué necesita." };
  if (pedido && pedido.total > TOPE) return { error: MUY_ALTO };
  const nuevo = await crearConsulta(base(), {
    ...d, responsable: d.responsable ?? REPARTO[d.categoria], origen: "manual", total, pedido: pedido && { ...pedido, total: total ?? pedido.total },
  });
  refrescar();
  return { id: nuevo };
}

export async function cambiarConsulta(consulta: string, campo: string, valor: string): Promise<Respuesta> {
  await exigirUsuario();
  const r = campoDe(Consulta, campo, valor);
  if ("error" in r) return { error: r.error! };
  await base().query(`update consultas set ${campo} = $2, actualizado = now() where id = $1`, [id.parse(consulta), r.valor]);
  refrescar();
  return {};
}

export async function guardarProductosDelPedido(consulta: string, datos: unknown): Promise<Respuesta> {
  await exigirUsuario();
  const r = Productos.safeParse(datos);
  if (!r.success) return { error: primerError(r.error) };
  const pedido = armarPedido(r.data);
  if (pedido && pedido.total > TOPE) return { error: MUY_ALTO };
  await base().query("update consultas set detalle = $2::jsonb, medio_pago = $3, total = $4, actualizado = now() where id = $1",
    [id.parse(consulta), pedido ? JSON.stringify(pedido.detalle) : null, r.data.medio_pago, pedido?.total ?? null]);
  refrescar();
  return {};
}

export async function asociarCliente(consulta: string, contacto: string): Promise<Respuesta> {
  const usuario = await exigirUsuario();
  await cambiarCliente(base(), id.parse(consulta), id.parse(contacto), usuario.nombre);
  refrescar();
  return {};
}

export async function borrarPedido(consulta: string): Promise<Respuesta> {
  const usuario = await exigirUsuario();
  await borrarConsulta(base(), id.parse(consulta), usuario.nombre);
  refrescar();
  return {};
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
