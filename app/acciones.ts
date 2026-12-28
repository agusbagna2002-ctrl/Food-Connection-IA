"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearConsulta, type Pedido } from "@/src/base";
import { cambiar, cargar, OBJETOS, type Objeto, type Quien } from "@/src/cambios";
import { guardarContacto, importarContactos, leerArchivo, type Importacion } from "@/src/contactos";
import { CATEGORIAS, NOMBRES, REPARTO, type Responsable } from "@/src/derivacion";
import { anotar, borrarConsulta, borrarRubro, cambiarCliente, cambiarEstado, crearRubro, deshacerMovimiento, renombrarRubro, type SusProductos } from "@/src/panel";
import { ESTADOS, type Estado } from "@/src/estados";
import { archivarPropiedad, cambiarValor, crearPropiedad, delSistema, editarDelSistema, editarPropiedad, NoValido, ordenarPropiedades, restaurarDelSistema, validarCarga } from "@/src/propiedades-base";
import { faltaCargar, ID_SISTEMA, noSeVacia } from "@/src/sistema";
import { recibirPedidoWeb, type ResultadoWeb } from "@/src/pedido-web";
import { EstadoPrueba, FalloPrueba, negocioDePrueba, probar, type TurnoDePrueba } from "@/src/prueba";
import { avisos, base, claude } from "@/src/servicios";
import { ROLES, type Rol } from "@/src/permisos";
import { COOKIE, exigirPermiso, opcionesCookie } from "@/src/sesion";
import { normalizarCuit, normalizarDni } from "@/src/documentos";
import { normalizarTelefono } from "@/src/telefono";
import { plano } from "@/src/texto";
import { preparar as prepararApp } from "@/src/preparacion";
import { agregarAlEquipo, cambiarRol, cerrarSesion, ingresar, quitarDelEquipo } from "@/src/usuarios";

export type Aviso = { error?: string; ok?: string } | undefined;

const vacioEsNada = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const texto = (max: number) => z.preprocess(vacioEsNada, z.string().trim().max(max).nullable());
const entero = z.preprocess(
  (v) => (typeof v === "string" ? (v.trim() === "" ? null : Number(v.replace(/[$.\s]/g, ""))) : v),
  z.number({ error: "Hay un número mal escrito. Usá solo números enteros." }).int().nonnegative().max(2_000_000_000).nullable());
const fecha = z.preprocess(vacioEsNada, z.iso.date().nullable());
const id = z.string().regex(/^\d+$/);

const desdeElPanel = (usuario: { nombre: string }): Quien => ({ autor: usuario.nombre, origen: "panel" });
const primerError = (e: z.ZodError) => e.issues[0]?.message ?? "Revisá los datos.";
/** Corre algo que puede encontrar un dato mal cargado, y lo devuelve como un aviso. */
async function revisando<T>(accion: () => Promise<T>): Promise<{ error: string } | { error?: undefined; valor: T }> {
  try {
    return { valor: await accion() };
  } catch (e) {
    if (e instanceof NoValido) return { error: e.message };
    throw e;
  }
}
/** Las propiedades que mandó un formulario de carga. */
const Propias = z.record(z.string().max(60), z.string().max(8000)).optional().catch(undefined);
const propiasDe = (objeto: Objeto, datos: unknown) =>
  revisando(() => validarCarga(base(), objeto, Propias.parse((datos as { propiedades?: unknown } | null)?.propiedades)));
/** Lo que un administrador volvió obligatorio entre los datos que vienen con la app. Solo para la carga a mano. */
const exigir = async (objeto: Objeto, datos: Record<string, unknown>): Promise<string | undefined> => {
  const falta = faltaCargar(await delSistema(base(), objeto), datos);
  return falta && `"${falta.etiqueta}" es obligatorio.`;
};
const alVaciar = async (objeto: Objeto, campo: string, valor: unknown): Promise<string | undefined> => {
  const p = noSeVacia(await delSistema(base(), objeto), campo, valor);
  return p && `"${p.etiqueta}" es obligatorio.`;
};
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

const rol = z.enum(Object.keys(ROLES) as [Rol, ...Rol[]], { error: "Elegí un permiso." });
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

/** Devuelve la contraseña para mostrarla esa única vez. */
export async function agregarPersona(datos: unknown): Promise<Respuesta<{ clave: string }>> {
  const usuario = await exigirPermiso("ajustes");
  if (usuario.error !== undefined) return usuario;
  const r = Persona.extend({ rol }).safeParse(datos);
  if (!r.success) return { error: primerError(r.error) };
  const clave = await agregarAlEquipo(base(), r.data.email, r.data.nombre, r.data.rol);
  refrescar();
  return { clave };
}

const ULTIMO = "Tiene que quedar al menos un administrador. Antes dale ese permiso a otra persona.";

export async function cambiarPermiso(persona: string, nuevo: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("ajustes");
  if (usuario.error !== undefined) return usuario;
  if (!(await cambiarRol(base(), id.parse(persona), rol.parse(nuevo)))) return { error: ULTIMO };
  refrescar();
  return {};
}

export async function quitarPersona(persona: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("ajustes");
  if (usuario.error !== undefined) return usuario;
  if (!(await quitarDelEquipo(base(), id.parse(persona)))) return { error: ULTIMO };
  refrescar();
  return {};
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

/** Deja un dato escrito siempre igual, o avisa si no es válido. */
const limpiar = (como: (t: string) => string | undefined, error: string) => (t: string | null, ctx: z.RefinementCtx) => {
  const limpio = t && como(t);
  if (limpio === undefined) ctx.addIssue({ code: "custom", message: error });
  return limpio || null;
};

// Cada campo se guarda solo, al salir de él. El teléfono queda siempre escrito igual.
const Contacto = z.object({
  nombre: z.string({ error: "Falta el nombre." }).trim().min(1, "El nombre es obligatorio.").max(120),
  telefono: z.string({ error: "Falta el celular." }).trim().min(1, "El celular es obligatorio.").max(40).transform(limpiar(normalizarTelefono, TELEFONO)),
  apellido: texto(120), fuente: texto(80),
  dni: texto(20).transform(limpiar(normalizarDni, "Revisá el DNI: son 7 u 8 números.")),
  cuit: texto(20).transform(limpiar(normalizarCuit, "Revisá el CUIT/CUIL: son 11 números y alguno no coincide.")),
  email: z.preprocess(vacioEsNada, z.email("Ese mail no parece válido.").max(200).toLowerCase().nullable()),
  empresa: texto(120), notas: texto(4000), tipo,
});

export async function crearContacto(datos: unknown): Promise<Respuesta<{ id: string; nuevo: boolean }>> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  // Lo obligatorio es para quien carga a mano. Lo que entra solo se guarda con lo que traiga.
  const r = Contacto.partial().required({ nombre: true, telefono: true }).safeParse(datos);
  if (!r.success) return { error: primerError(r.error) };
  const falta = await exigir("cliente", r.data);
  if (falta) return { error: falta };
  const limpio = Object.fromEntries(Object.entries(r.data).map(([k, v]) => [k, v ?? undefined]));
  const propias = await propiasDe("cliente", datos);
  if (propias.error !== undefined) return propias;
  const guardado = await guardarContacto(base(), { ...limpio, propiedades: propias.valor }, "manual", usuario.nombre);
  refrescar();
  return guardado;
}

export async function cambiarContacto(contacto: string, campo: string, valor: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const r = campoDe(Contacto, campo, valor);
  if ("error" in r) return { error: r.error! };
  const falta = await alVaciar("cliente", campo, r.valor);
  if (falta) return { error: falta };
  try {
    await cambiar(base(), "contactos", "id = $1", `${campo} = $2`, [id.parse(contacto), r.valor], desdeElPanel(usuario));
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
  const usuario = await exigirPermiso("borrar");
  if (usuario.error !== undefined) return usuario;
  await base().query("delete from contactos where id = $1", [id.parse(contacto)]);
  refrescar();
  return {};
}

export async function pausar(contacto: string, pausada: boolean): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  await base().query(
    "update contactos set pausado_hasta = case when $2 then 'infinity'::timestamptz end, derivado_a = null where id = $1",
    [id.parse(contacto), pausada]);
  return {};
}

export async function agregarNota(contacto: string, nota: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const r = z.string().trim().min(1, "La nota está vacía.").max(4000).safeParse(nota);
  if (!r.success) return { error: primerError(r.error) };
  await anotar(base(), { contacto: id.parse(contacto), tipo: "nota", autor: usuario.nombre, texto: r.data });
  return {};
}

export async function importar(_: { error?: string; resultado?: Importacion } | undefined, f: FormData): Promise<{ error?: string; resultado?: Importacion }> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const archivo = f.get("archivo");
  if (!(archivo instanceof File) || !archivo.size) return { error: "Elegí un archivo." };
  if (!/\.(csv|txt)$/i.test(archivo.name)) return { error: "Tiene que ser un CSV. En Excel o Google Sheets: Archivo, Descargar, CSV." };
  try {
    const resultado = await importarContactos(base(), leerArchivo(new Uint8Array(await archivo.arrayBuffer())), usuario.nombre);
    revalidatePath("/contactos");
    return { resultado };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo leer el archivo." };
  }
}

// ---- Consultas y pedidos ----

export async function moverConsulta(consulta: string, estado: string): Promise<Respuesta<{ movimiento?: string }>> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const nuevo = z.enum(Object.keys(ESTADOS) as [Estado, ...Estado[]]).parse(estado);
  const movimiento = await cambiarEstado(base(), id.parse(consulta), nuevo, usuario.nombre);
  refrescar();
  return { movimiento };
}

export async function deshacer(movimiento: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const listo = await deshacerMovimiento(base(), id.parse(movimiento), usuario.nombre);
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
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const r = Consulta.partial().required({ categoria: true, resumen: true }).extend({ contacto: id, productos: Productos }).safeParse(datos);
  if (!r.success) return { error: primerError(r.error) };
  const { productos, total, ...d } = r.data;
  const pedido = armarPedido(productos);
  if (!d.resumen && !pedido) return { error: "Elegí algún producto o escribí qué necesita." };
  if (pedido && pedido.total > TOPE) return { error: MUY_ALTO };
  const falta = await exigir("pedido", { ...d, total: total ?? pedido?.total });
  if (falta) return { error: falta };
  const propias = await propiasDe("pedido", datos);
  if (propias.error !== undefined) return propias;
  const nuevo = await crearConsulta(base(), {
    ...d, propiedades: propias.valor, responsable: d.responsable ?? REPARTO[d.categoria], origen: "manual", autor: usuario.nombre, total, pedido: pedido && { ...pedido, total: total ?? pedido.total },
  });
  refrescar();
  return { id: nuevo };
}

export async function cambiarConsulta(consulta: string, campo: string, valor: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const r = campoDe(Consulta, campo, valor);
  if ("error" in r) return { error: r.error! };
  const falta = await alVaciar("pedido", campo, r.valor);
  if (falta) return { error: falta };
  await cambiar(base(), "consultas", "id = $1", `${campo} = $2, actualizado = now()`, [id.parse(consulta), r.valor], desdeElPanel(usuario));
  refrescar();
  return {};
}

export async function guardarProductosDelPedido(consulta: string, datos: unknown): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const r = Productos.safeParse(datos);
  if (!r.success) return { error: primerError(r.error) };
  const pedido = armarPedido(r.data);
  if (pedido && pedido.total > TOPE) return { error: MUY_ALTO };
  await cambiar(base(), "consultas", "id = $1", "detalle = $2::jsonb, medio_pago = $3, total = $4, actualizado = now()",
    [id.parse(consulta), pedido ? JSON.stringify(pedido.detalle) : null, r.data.medio_pago, pedido?.total ?? null], desdeElPanel(usuario));
  refrescar();
  return {};
}

export async function asociarCliente(consulta: string, contacto: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  await cambiarCliente(base(), id.parse(consulta), id.parse(contacto), usuario.nombre);
  refrescar();
  return {};
}

export async function borrarPedido(consulta: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("borrar");
  if (usuario.error !== undefined) return usuario;
  await borrarConsulta(base(), id.parse(consulta), usuario.nombre);
  refrescar();
  return {};
}

// ---- Productos ----

const positivo = entero.transform((n) => n || null); // un precio o un lote en 0 es "sin cargar"
const Producto = z.object({
  nombre: z.string().trim().min(1, "El nombre es obligatorio.").max(200), rubro: z.string().min(1, "Elegí un rubro.").max(60),
  incluye: texto(2000), unidad: texto(100), hasta: fecha,
  personas: positivo, lote: positivo, efectivo: positivo, transferencia: positivo,
  activo: z.enum(["si", "no"]).transform((v) => v === "si"),
});
const sinRubro = (e: unknown) => (e as { code?: string }).code === "23503";
const YA_NO = "Ese rubro ya no existe. Recargá la página.";

export async function crearProducto(datos: unknown): Promise<Respuesta<{ id: string }>> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const r = Producto.omit({ activo: true }).safeParse(datos);
  if (!r.success) return { error: primerError(r.error) };
  const falta = await exigir("producto", r.data);
  if (falta) return { error: falta };
  const propias = await propiasDe("producto", datos);
  if (propias.error !== undefined) return propias;
  const d = r.data;
  const nuevo = `${plano(d.nombre).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}-${Date.now().toString(36)}`;
  try {
    await cargar(base(), "productos",
      `insert into productos (id, nombre, rubro, incluye, unidad, hasta, personas, lote, efectivo, transferencia, propiedades)
       values ($1, $2, $3, $4, $5, $6::date, $7, $8, $9, $10, $11::jsonb)`,
      [nuevo, d.nombre, d.rubro, d.incluye, d.unidad, d.hasta, d.personas, d.lote, d.efectivo, d.transferencia, JSON.stringify(propias.valor)], desdeElPanel(usuario));
  } catch (e) {
    if (sinRubro(e)) return { error: YA_NO };
    throw e;
  }
  refrescar();
  return { id: nuevo };
}

const idProducto = z.string().min(1).max(100);
export async function cambiarProducto(producto: string, campo: string, valor: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const r = campoDe(Producto, campo, valor);
  if ("error" in r) return { error: r.error! };
  const falta = await alVaciar("producto", campo, r.valor);
  if (falta) return { error: falta };
  try {
    await cambiar(base(), "productos", "id = $1", `${campo} = $2`, [idProducto.parse(producto), r.valor], desdeElPanel(usuario));
  } catch (e) {
    if (sinRubro(e)) return { error: YA_NO };
    throw e;
  }
  refrescar();
  return {};
}

/** Los pedidos guardan una copia de sus productos, así que no cambian. */
export async function borrarProducto(producto: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("borrar");
  if (usuario.error !== undefined) return usuario;
  await base().query("delete from productos where id = $1", [idProducto.parse(producto)]);
  refrescar();
  return {};
}

const NombreRubro = z.string().trim().min(1, "Escribí el nombre del rubro.").max(60);
const REPETIDO = "Ya hay un rubro con ese nombre.";

export async function agregarRubro(nombre: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const r = NombreRubro.safeParse(nombre);
  if (!r.success) return { error: primerError(r.error) };
  if (!(await crearRubro(base(), r.data))) return { error: REPETIDO };
  refrescar();
  return {};
}

export async function cambiarRubro(nombre: string, nuevo: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const r = NombreRubro.safeParse(nuevo);
  if (!r.success) return { error: primerError(r.error) };
  if (!(await renombrarRubro(base(), nombre, r.data, usuario.nombre))) return { error: REPETIDO };
  refrescar();
  return {};
}

const Destino = z.union([z.object({ pasarA: z.string().min(1).max(60) }), z.literal("eliminar"), z.null()]);
export async function eliminarRubro(nombre: string, productos: SusProductos): Promise<Respuesta> {
  const usuario = await exigirPermiso("borrar");
  if (usuario.error !== undefined) return usuario;
  const que = Destino.parse(productos);
  try {
    await borrarRubro(base(), nombre, que, usuario.nombre);
  } catch (e) {
    if (sinRubro(e)) return { error: "Los rubros cambiaron mientras tanto y no se borró nada. Recargá la página y probá de nuevo." };
    throw e;
  }
  refrescar();
  return {};
}

// ---- Propiedades ----

const objetoValido = z.enum(Object.keys(OBJETOS) as [Objeto, ...Objeto[]]);

/** Cambia una propiedad creada por el equipo en un cliente, un pedido o un producto. */
export async function cambiarPropia(objeto: Objeto, de: string, nombre: string, valor: string): Promise<Respuesta> {
  const usuario = await exigirPermiso("cargar");
  if (usuario.error !== undefined) return usuario;
  const cual = objetoValido.parse(objeto);
  const suId = cual === "producto" ? idProducto.parse(de) : id.parse(de);
  const r = await revisando(() => cambiarValor(base(), cual, suId, nombre, valor, desdeElPanel(usuario)));
  if (r.error === undefined) refrescar();
  return r.error === undefined ? {} : r;
}

export async function agregarPropiedad(datos: unknown): Promise<Respuesta<{ id: string }>> {
  const usuario = await exigirPermiso("ajustes");
  if (usuario.error !== undefined) return usuario;
  const r = await revisando(() => crearPropiedad(base(), datos));
  if (r.error !== undefined) return r;
  refrescar();
  return { id: r.valor };
}

export async function cambiarPropiedad(propiedad: string, datos: unknown): Promise<Respuesta> {
  const usuario = await exigirPermiso("ajustes");
  if (usuario.error !== undefined) return usuario;
  const r = await revisando(() => editarPropiedad(base(), id.parse(propiedad), datos));
  if (r.error !== undefined) return r;
  refrescar();
  return {};
}

/** Las que vienen con la app. `datos` en null las deja como vinieron. */
export async function cambiarDelSistema(objeto: Objeto, propiedad: string, datos: unknown): Promise<Respuesta> {
  const usuario = await exigirPermiso("ajustes");
  if (usuario.error !== undefined) return usuario;
  const cual = objetoValido.parse(objeto);
  const nombre = z.string().startsWith(ID_SISTEMA).max(80).parse(propiedad).slice(ID_SISTEMA.length);
  const r = await revisando(async () => { await (datos === null ? restaurarDelSistema(base(), cual, nombre) : editarDelSistema(base(), cual, nombre, datos)); });
  if (r.error !== undefined) return r;
  refrescar();
  return {};
}

export async function archivar(propiedad: string, archivada: boolean): Promise<Respuesta> {
  const usuario = await exigirPermiso("ajustes");
  if (usuario.error !== undefined) return usuario;
  await archivarPropiedad(base(), id.parse(propiedad), z.boolean().parse(archivada));
  refrescar();
  return {};
}

export async function ordenar(objeto: Objeto, ids: string[]): Promise<Respuesta> {
  const usuario = await exigirPermiso("ajustes");
  if (usuario.error !== undefined) return usuario;
  await ordenarPropiedades(base(), objetoValido.parse(objeto), z.array(z.string().max(80)).max(1000).parse(ids));
  refrescar();
  return {};
}

// ---- Chat de prueba con la IA ----

export async function probarConi(texto: string, previo?: unknown): Promise<Respuesta<TurnoDePrueba>> {
  const usuario = await exigirPermiso("ajustes");
  if (usuario.error !== undefined) return usuario;
  if (!process.env.ANTHROPIC_API_KEY) return { error: "Falta la clave de Claude. Recargá la página para ver los pasos." };
  const r = z.object({ texto: z.string().trim().min(1, "Escribí un mensaje.").max(2000), previo: EstadoPrueba.optional() }).safeParse({ texto, previo });
  if (!r.success) return { error: "No se pudo seguir esta charla. Empezá de nuevo." };
  try {
    return await base().aparte((conexion) => probar(conexion, claude(), negocioDePrueba().negocio, r.data.texto, r.data.previo));
  } catch (e) {
    if (e instanceof FalloPrueba) return { error: e.message };
    throw e;
  }
}

// ---- Página pública de pedidos ----

export async function enviarPedido(datos: unknown, trampa: string): Promise<ResultadoWeb> {
  if (process.env.PAGINA_PEDIDOS !== "si") return { ok: false, error: "Esta página no está activa." };
  if (trampa) return { ok: true, total: null }; // campo invisible: solo lo completa un robot
  return recibirPedidoWeb(datos, { db: base(), avisos: avisos() });
}
