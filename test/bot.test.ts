import { createHmac } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { beforeEach, expect, test, vi } from "vitest";
import { actualizarTablas } from "../src/actualizaciones";
import { type Base, completarDatos, crearConsulta } from "../src/base";
import { leerCambio } from "../src/cambio-legible";
import { cambiar, cambiosDe, cargar } from "../src/cambios";
import { hoyEnArgentina, leerCatalogo } from "../src/catalogo";
import { aCsv, guardarContacto, importarContactos, leerArchivo } from "../src/contactos";
import { categoriaDeAsunto, tiposDePedido } from "../src/derivacion";
import { normalizarCuit, normalizarDni } from "../src/documentos";
import { fuenteDe } from "../src/fuentes";
import { recibirFormulario } from "../src/formulario";
import {
  anotar, borrarConsulta, borrarRubro, crearRubro, renombrarRubro, rubros, todosLosProductos, buscarContactos, cambiarCliente, cambiarEstado, consultasDe, deshacerMovimiento, historia, tablero,
} from "../src/panel";
import { diferencia, estadias, horaDe, leerPeriodo, periodoAnterior, type Cifra } from "../src/metricas";
import { leerOperacion, leerVentas } from "../src/metricas-base";
import { cumple, enFicha, type Propiedad, type TipoPropiedad, type Valor } from "../src/propiedades";
import {
  archivarPropiedad, cambiarValor, crearPropiedad, delSistema, editarDelSistema, editarPropiedad, NoValido, ordenarPropiedades, paraDescargar, propiedadesDe, restaurarDelSistema, validar, validarCarga,
} from "../src/propiedades-base";
import { DEL_SISTEMA, faltaCargar, noSeVacia, textosDe } from "../src/sistema";
import { recibirPedidoCatalogo } from "../src/pedido-catalogo";
import { crearTablas, hayUsuarios, preparar } from "../src/preparacion";
import { recibirPedidoWeb } from "../src/pedido-web";
import { normalizarTelefono } from "../src/telefono";
import { puede, ROLES, type Permiso, type Rol } from "../src/permisos";
import { agregarAlEquipo, cambiarRol, cerrarSesion, crearUsuario, equipo, ingresar, quitarDelEquipo, usuarioDeSesion } from "../src/usuarios";
import { leerEntorno, leerNegocio } from "../src/config";
import { mencionaAlergia, montos, pareceConfirmarPago } from "../src/controles";
import { cotizar } from "../src/cotizador";
import { recibir, verificar } from "../src/webhook";
import { FalloPrueba, negocioDePrueba, probar, type EstadoPrueba } from "../src/prueba";
import { crearWhatsApp } from "../src/whatsapp";

const entorno = leerEntorno({
  WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "111", WHATSAPP_APP_SECRET: "secreto",
  WHATSAPP_VERIFY_TOKEN: "clave", WHATSAPP_PLANTILLA_AVISO: "nueva_consulta",
});
const telefonos = { TELEFONO_ADMINISTRACION: "5491100000001", TELEFONO_LUCA: "5491100000002" };

let db: Base;
let enviados: any[];
let pedidosAClaude: any[];
let guion: object[][];
let n = 0;

// Con TEST_DATABASE_URL corre contra un Postgres real; si no, en memoria.
const pool = process.env.TEST_DATABASE_URL ? new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL }) : undefined;
let memoria: PGlite | undefined;

beforeEach(async () => {
  const sql = (await readFile("sql/001_tablas.sql", "utf8")) + (await readFile("sql/002_catalogo_inicial.sql", "utf8"));
  const todo = `drop table if exists propiedades_sistema, propiedades, cambios, rubros, actividad, contactos, mensajes, consultas, presupuestos, productos, usuarios, sesiones cascade; ${sql}`;
  if (pool) await pool.query(todo);
  else await (memoria ??= new PGlite()).exec(todo);
  // PGlite no acepta varias sentencias juntas en query, y Postgres sí.
  db = (pool ?? { query: async (q: string, v?: unknown[]) => (v ? memoria!.query(q, v) : (await memoria!.exec(q)).at(-1) ?? { rows: [] }) }) as unknown as Base;
  await actualizarTablas(db);
  enviados = []; pedidosAClaude = []; guion = [];
});

const ventasDe = (filtros = "", hoy?: string) => leerVentas(db, new URLSearchParams(filtros), hoy);
const texto = (text: string) => [{ type: "text", text }];
const usar = (name: string, input: object) => [{ type: "tool_use", id: `toolu_${++n}`, name, input }];

const claude = new Anthropic({
  apiKey: "prueba", maxRetries: 0,
  fetch: async (_url, init) => {
    pedidosAClaude.push(JSON.parse(String(init!.body)));
    const content = guion.shift();
    if (!content) return new Response('{"type":"error","error":{"type":"api_error","message":"caída"}}', { status: 500 });
    const stop_reason = content.some((b: any) => b.type === "tool_use") ? "tool_use" : "end_turn";
    return Response.json({ id: `msg_${++n}`, type: "message", role: "assistant", model: "m", content, stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
  },
});
const whatsapp = crearWhatsApp(entorno, async (_url, init) => {
  enviados.push(JSON.parse(String(init!.body)));
  return Response.json({ messages: [{ id: `wamid.salida${++n}` }] });
});

const firmar = (c: string) => `sha256=${createHmac("sha256", "secreto").update(c).digest("hex")}`;
async function llega(mensajes: object[], { firma, negocio = {}, contacto = { wa_id: "549111", user_id: "AR.1", profile: { name: "Ana" } } as object } = {} as any) {
  const cuerpo = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ id: "1", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "111" }, contacts: [contacto], messages: mensajes } }] }],
  });
  const tareas: Promise<unknown>[] = [];
  const r = await recibir(
    new Request("https://x/api/webhook", { method: "POST", body: cuerpo, headers: { "x-hub-signature-256": firma ?? firmar(cuerpo) } }),
    entorno, { db, claude, whatsapp, negocio: leerNegocio({ ...telefonos, ...negocio }) }, (p) => tareas.push(p), 0);
  await Promise.all(tareas);
  return r;
}
const msj = (body: string, id = `wamid.${++n}`) => ({ from: "549111", from_user_id: "AR.1", id, timestamp: "1", type: "text", text: { body } });
const filas = async (t: string) => (await db.query<any>(`select * from ${t} order by id`)).rows;

test("verificación de Meta", async () => {
  const url = (t: string) => new Request(`https://x/api/webhook?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=42`);
  expect(await verificar(url("clave"), entorno).text()).toBe("42");
  expect(verificar(url("otra"), entorno).status).toBe(403);
});

test("rechaza una firma falsa y no guarda nada", async () => {
  expect((await llega([msj("hola")], { firma: "sha256=00" })).status).toBe(401);
  expect(await filas("mensajes")).toHaveLength(0);
});

test("cotiza con el catálogo y guarda el presupuesto", async () => {
  guion = [
    usar("ver_catalogo", {}),
    usar("calcular_presupuesto", { items: [{ id: "promo-2", cantidad: 2 }], medio_pago: "efectivo" }),
    texto("Son *$414.000* en efectivo, estimado. Lo confirma el equipo."),
  ];
  await llega([msj("2 packs de pernil en efectivo")]);
  expect(enviados).toHaveLength(1);
  expect(enviados[0]).toMatchObject({ to: "549111", text: { body: "Son *$414.000* en efectivo, estimado. Lo confirma el equipo." } });
  expect((await filas("presupuestos"))[0].total).toBe(414000);
});

test("frena un precio inventado y pasa con una persona", async () => {
  guion = [texto("Te lo dejo en $99.000")];
  await llega([msj("precio?")]);
  expect(enviados[0].text.body).not.toContain("99.000");
  expect(enviados[0].text.body).toContain("wa.me/5491100000002");
});

test("frena una confirmación de pago", async () => {
  guion = [texto("¡Listo! Recibimos tu pago, quedó reservado.")];
  await llega([msj("ya transferí")]);
  expect(enviados[0].text.body).not.toContain("Recibimos");
  expect((await filas("consultas"))[0].categoria).toBe("comprobante_o_pago");
});

test("evento empresarial va a Jazmín, avisa y pausa a la IA", async () => {
  guion = [usar("derivar", { categoria: "evento_empresarial", resumen: "Desayuno\npara 50" }), texto("¡Genial! Te paso con el equipo.")];
  await llega([msj("desayuno para mi empresa, 50 personas")]);
  expect(enviados[0].text.body).toContain("wa.me/5491100000001");
  expect(enviados[1]).toMatchObject({ to: "5491100000001", type: "template" });
  expect(enviados[1].template.components[0].parameters[3].text).toBe("Desayuno para 50");
  expect((await filas("consultas"))[0]).toMatchObject({ responsable: "administracion", aviso_enviado: true });
  await llega([msj("hola?")]);
  expect(pedidosAClaude).toHaveLength(2); // no volvió a llamar a la IA
  expect(enviados[2].text.body).toContain("ya la tiene Jazmín");
});

test("sin número de Nico, los espacios van a Jazmín", async () => {
  guion = [usar("derivar", { categoria: "espacio_para_evento", resumen: "Rooftop" }), texto("Te paso.")];
  await llega([msj("alquilan el rooftop?")]);
  expect(enviados[0].text.body).toContain("wa.me/5491100000001");
});

test("alergias: nunca contesta la IA", async () => {
  await llega([msj("¿tienen algo para celíacos?")]);
  expect(pedidosAClaude).toHaveLength(0);
  expect(enviados[0].text.body).toContain("wa.me/");
});

test("mensaje repetido: una sola respuesta", async () => {
  guion = [texto("¡Hola!"), texto("¡Hola de nuevo!")];
  const m = msj("hola");
  await llega([m]); await llega([m]);
  expect(enviados).toHaveLength(1);
});

test("varios mensajes juntos: una sola respuesta que los ve todos", async () => {
  guion = [texto("¡Hola!")];
  await llega([msj("hola"), msj("info"), msj("para 20")]);
  expect(enviados).toHaveLength(1);
  expect(pedidosAClaude[0].messages.map((m: any) => m.content)).toEqual(["hola", "info", "para 20"]);
});

test("dos avisos de Meta a la vez: no se pisan", async () => {
  guion = [texto("uno"), texto("dos")];
  await Promise.all([llega([msj("a")]), llega([msj("b")])]);
  expect((await filas("mensajes")).filter((m) => m.pendiente)).toHaveLength(0);
  expect(await filas("contactos")).toHaveLength(1);
  expect(enviados.length).toBeLessThanOrEqual(2);
});

test("contacto con el número oculto: responde por su id y no duplica la ficha", async () => {
  guion = [texto("¡Hola!"), texto("¡Hola otra vez!")];
  await llega([msj("hola")]);
  const { from, ...oculto } = msj("sigo acá");
  await llega([oculto], { contacto: { user_id: "AR.1", profile: { name: "Ana" } } });
  expect(await filas("contactos")).toHaveLength(1);
  const otro = { ...oculto, id: "wamid.otro", from_user_id: "AR.2" };
  guion = [texto("¡Hola!")];
  await llega([otro], { contacto: { user_id: "AR.2", profile: { name: "Beto" } } });
  expect(enviados[2]).toMatchObject({ recipient: "AR.2" });
  expect(enviados[2].to).toBeUndefined();
});

test("si Claude falla, el cliente igual llega a una persona", async () => {
  await llega([msj("hola")]);
  expect(enviados[0].text.body).toContain("wa.me/");
});

test("catálogo y cotizador", async () => {
  const dic = await leerCatalogo(db, new Date("2026-12-31T23:00:00-03:00"));
  const ene = await leerCatalogo(db, new Date("2027-01-01T00:30:00-03:00"));
  expect(dic.some((p) => p.id === "navidad-15")).toBe(true);
  expect(ene.some((p) => p.id === "navidad-15")).toBe(false);
  expect(hoyEnArgentina(new Date("2027-01-01T01:00:00Z"))).toBe("2026-12-31");
  expect(cotizar(dic, [{ id: "navidad-15", cantidad: 1 }], "transferencia")).toMatchObject({ ok: true, total: 130000 });
  expect(cotizar(dic, [{ id: "promo-2", cantidad: 1 }], "transferencia")).toMatchObject({ total: 230000 });
  expect(cotizar(dic, [{ id: "bun-pulled", cantidad: 45 }], "transferencia")).toMatchObject({ total: 111000 });
  expect(cotizar(dic, [{ id: "pinchos-pollo", cantidad: 30 }], "efectivo")).toMatchObject({ ok: false, motivo: expect.stringContaining("de a 20") });
  expect(cotizar(dic, [{ id: "svc-catering", cantidad: 1 }], "efectivo").ok).toBe(false);
});

test("pedido completo: cotiza, avisa que pagó y recién una persona confirma", async () => {
  guion = [
    usar("calcular_presupuesto", { items: [{ id: "promo-2", cantidad: 1 }], medio_pago: "efectivo" }),
    usar("guardar_datos", { nombre: "Ana Pérez", email: "ANA@x.com" }),
    usar("derivar", { categoria: "pedido", resumen: "Pack de pernil", fecha_evento: "2027-01-20", personas: 20, entrega: "retiro", horario: "10:00 hs" }),
    texto("¡Anotado! Son $207.000 estimados."),
  ];
  await llega([msj("quiero el pack de pernil en efectivo, soy Ana Pérez")]);
  await db.query("update contactos set pausado_hasta = null");
  guion = [usar("derivar", { categoria: "comprobante_o_pago", resumen: "Dice que transfirió" }), texto("Gracias, lo revisa el equipo.")];
  await llega([msj("ya transferí")]);
  let [c, ...resto] = await tablero(db);
  expect(resto).toHaveLength(0);
  expect(c).toMatchObject({ contacto: "Ana Pérez", estado: "esperando_pago", total: 207000, fecha_evento: "2027-01-20", personas: 20, entrega: "retiro", horario: "10:00 hs", confirmado_por: null });
  expect(c!.detalle).toMatchObject([{ id: "promo-2", cantidad: 1 }]);
  expect((await ventasDe()).actual.pedidos.valor).toBe(0);
  await cambiarEstado(db, c!.id, "confirmada", "Luca");
  [c] = await tablero(db);
  expect(c).toMatchObject({ confirmado_por: "Luca" });
  expect((await ventasDe()).actual).toMatchObject({ pedidos: { valor: 1 }, vendido: { valor: 207000 } });
  expect((await ventasDe()).productos.cifras[0]).toMatchObject({ nombre: "Fiesta con Pernil", unidades: 1 });
  await cambiarEstado(db, c!.id, "perdida", "Luca");
  expect((await ventasDe()).actual.vendido).toMatchObject({ valor: 0, lista: [] });
});

test("teléfonos argentinos escritos de todas las formas", () => {
  for (const t of ["11 1234-5678", "011 15 1234-5678", "+54 9 11 1234-5678", "5491112345678", "54 11 1234-5678", "9 11 1234 5678"]) {
    expect(normalizarTelefono(t), t).toBe("5491112345678");
  }
  expect(normalizarTelefono("0351 15 512-3456")).toBe("5493515123456");
  expect(normalizarTelefono("+598 99 123 456")).toBe("59899123456");
  expect(normalizarTelefono("1234-5678")).toBeUndefined();
});

test("importa una planilla sin duplicar ni pisar", async () => {
  await guardarContacto(db, { nombre: "Ana", telefono: "5491112345678" }, "manual");
  const csv = "Nombre y Apellido;Teléfono;Mail;Empresa\nOtra Ana;11 1234-5678;ana@x.com;ACME\nBeto;;BETO@x.com;\nSin datos;;;\nMal;123;;";
  const r = await importarContactos(db, leerArchivo(Buffer.from(csv, "latin1")));
  expect(r).toMatchObject({ nuevos: 1, completados: 1, salteados: [{ fila: 4 }, { fila: 5 }] });
  expect(await filas("contactos")).toMatchObject([{ nombre: "Ana", email: "ana@x.com", empresa: "ACME" }, { nombre: "Beto", email: "beto@x.com" }]);
  await expect(importarContactos(db, "a,b\n1,2")).rejects.toThrow("columna");
  expect(aCsv([{ x: "=1+1" }])).toContain("'=1+1");
});

test("el que ya estaba cargado y escribe por WhatsApp no se duplica", async () => {
  await guardarContacto(db, { nombre: "Ana", telefono: "549111" }, "manual");
  guion = [texto("¡Hola!")];
  await llega([msj("hola")]);
  expect(await filas("contactos")).toMatchObject([{ nombre: "Ana", bsuid: "AR.1", origen: "manual" }]);
});

test("formulario de la WordPress", async () => {
  const s = { db, avisos: { whatsapp, negocio: leerNegocio(telefonos) } };
  const mandar = (datos: object, clave = "k") => recibirFormulario(
    new Request("https://x", { method: "POST", headers: { authorization: `Bearer ${clave}` }, body: JSON.stringify(datos) }), "k", s);
  expect((await mandar({}, "otra")).status).toBe(401);
  expect((await mandar({ nombre: "Ana" })).status).toBe(422);
  expect((await mandar({ nombre: "Ana", telefono: "11 1234-5678", asunto: "Espacios para eventos", mensaje: "Hola" })).status).toBe(200);
  expect((await tablero(db))[0]).toMatchObject({ categoria: "espacio_para_evento", origen: "formulario", resumen: "Espacios para eventos: Hola" });
  expect(categoriaDeAsunto("Viandas o pedido chico")).toBe("viandas");
  expect(categoriaDeAsunto("Evento empresarial")).toBe("evento_empresarial");
  expect(categoriaDeAsunto("Cumpleaños y fiestas")).toBe("cumpleanos_o_fiesta");
});

test("pedido desde la página web: el total lo pone el servidor", async () => {
  const pedido = { nombre: "Ana", telefono: "11 1234-5678", email: "", fecha: "", entrega: "retiro", comentarios: "", medio_pago: "efectivo", items: [{ id: "promo-2", cantidad: 1 }], total: 1 };
  expect(await recibirPedidoWeb(pedido, { db })).toEqual({ ok: true, total: 207000 });
  expect(await recibirPedidoWeb({ ...pedido, items: [{ id: "pinchos-pollo", cantidad: 5 }] }, { db })).toMatchObject({ ok: false });
  expect(await recibirPedidoWeb({ ...pedido, telefono: "11 1234-5679", items: [{ id: "svc-catering", cantidad: 1 }] }, { db })).toEqual({ ok: true, total: null });
  expect(await tablero(db)).toHaveLength(2);
});

test("pedido desde el catálogo, con los campos que manda su formulario", async () => {
  const mandar = async (datos: object, clave = "k") => (await recibirPedidoCatalogo(
    new Request("https://x", { method: "POST", headers: { authorization: `Bearer ${clave}` }, body: JSON.stringify(datos) }), "k", { db })).status;
  const pinchos = { name: "Pinchos", qty: 20, price: 1, unit_price: 1, subtotal: "20", type: "producto", itemType: "product", catalog_id: "pinchos-pollo", flavors: ["BBQ"] };
  const pedido = {
    client_name: "Ana", client_phone: "11 1234-5678", client_email: "ana@x.com", event_date: "2027-02-10", delivery_type: "envio",
    delivery_address: "Calle 123 · Piso 2 · Palermo", delivery_schedule: "8 a 10 hs", delivery_cost: 7500, notes: "Tocar timbre",
    items_summary: "x", items_detail: { "pinchos-pollo": pinchos }, cash_on_delivery: true, status: "pendiente", include_delivery_in_total: false,
  };
  expect(await mandar(pedido, "otra")).toBe(401);
  expect(await mandar({ ...pedido, items_detail: {} })).toBe(400);
  expect(await tablero(db)).toHaveLength(0);

  expect(await mandar(pedido)).toBe(200);
  // El precio sale de nuestra base, no de lo que manda el navegador.
  expect((await tablero(db))[0]).toMatchObject({
    contacto: "Ana", email: "ana@x.com", categoria: "pedido", responsable: "luca", estado: "presupuestada", fecha_evento: "2027-02-10", total: 37800, medio_pago: "efectivo",
    entrega: "envio", direccion: "Calle 123 · Piso 2 · Palermo", horario: "8 a 10 hs", costo_envio: 7500,
    resumen: "20 x Pinchos (BBQ)\nPaga en efectivo\nComentarios: Tocar timbre",
  });

  // Otro pedido del mismo cliente entra aparte. Un servicio por persona o un producto desconocido quedan sin total.
  const retiro = { ...pedido, client_email: null, event_date: null, delivery_type: "retiro", delivery_address: null, delivery_schedule: "10:00 hs", delivery_cost: 0, notes: null, cash_on_delivery: false };
  expect(await mandar({ ...retiro, items_detail: { "svc-catering": { name: "Catering", qty: 1, pax: 50, price: 900000, catalog_id: "svc-catering", itemType: "service" } } })).toBe(200);
  expect(await mandar({ ...retiro, client_phone: "123", items_detail: { nuevo: { name: "Algo nuevo", qty: 1 } } })).toBe(200);
  const [raro, servicio] = (await tablero(db)).filter((c) => c.entrega === "retiro");
  expect(servicio).toMatchObject({ contacto: "Ana", personas: 50, total: null, horario: "10:00 hs", costo_envio: null });
  expect(raro).toMatchObject({ total: null, telefono: null, resumen: expect.stringContaining("Teléfono para revisar: 123") });
});

test("usuarios: entra, sale y se bloquea", async () => {
  await crearUsuario(db, "Luca@x.com", "Luca", "una-clave-larga", "data_entry");
  const token = await ingresar(db, "luca@x.com", "una-clave-larga");
  expect(await usuarioDeSesion(db, token!)).toEqual({ id: expect.any(String), nombre: "Luca", rol: "data_entry" });
  await cerrarSesion(db, token!);
  expect(await usuarioDeSesion(db, token!)).toBeUndefined();
  expect(await ingresar(db, "nadie@x.com", "una-clave-larga")).toBeUndefined();
  for (let i = 0; i < 8; i++) expect(await ingresar(db, "luca@x.com", "mal")).toBeUndefined();
  expect(await ingresar(db, "luca@x.com", "una-clave-larga")).toBeUndefined();
});

test("preparar: pide la clave de Vercel y se cierra con el primer usuario", async () => {
  const datos = { nombre: "Ana", email: "ana@x.com", clave: "una-clave-larga", instalacion: "frase-de-prueba" };
  await db.query("drop table usuarios cascade");
  expect(await hayUsuarios(db)).toBe(false);
  vi.stubEnv("DATABASE_URL", "x");
  vi.stubEnv("CLAVE_INICIAL", "corta");
  expect(await preparar({ ...datos, instalacion: "corta" }, db)).toContain("configurar");
  vi.stubEnv("CLAVE_INICIAL", "frase-de-prueba");
  expect(await preparar({ ...datos, instalacion: "otra-frase-mas" }, db)).toContain("no coincide");
  expect(await hayUsuarios(db)).toBe(false);
  expect(await preparar(datos, db)).toBeUndefined();
  expect(await ingresar(db, "ana@x.com", "una-clave-larga")).toBeTruthy();
  expect(await preparar({ ...datos, email: "otro@x.com" }, db)).toContain("ya tiene usuarios");
  expect(await equipo(db)).toEqual([{ id: expect.any(String), nombre: "Ana", email: "ana@x.com", rol: "administrador" }]);
  const nueva = await agregarAlEquipo(db, "ana@x.com", "Ana", "lector");
  expect((await equipo(db))[0]!.rol).toBe("administrador"); // cambiarle la contraseña no le cambia el permiso
  expect(await ingresar(db, "ana@x.com", "una-clave-larga")).toBeUndefined();
  expect(await ingresar(db, "ana@x.com", nueva)).toBeTruthy();
  vi.unstubAllEnvs();
});

test("la IA guarda el mail y no lo vuelve a pedir", async () => {
  const ficha = () => pedidosAClaude.filter((p) => p.system).at(-1).system[1].text;
  guion = [usar("guardar_datos", { email: "ANA@x.com" }), texto("¡Gracias!"), texto("¿Para qué fecha?")];
  await llega([msj("mi mail es ANA@x.com")]);
  expect(ficha()).toContain("ya está cargado: nada");
  expect((await filas("contactos"))[0].email).toBe("ana@x.com");
  await llega([msj("quiero un pack")]);
  expect(ficha()).toContain("ya está cargado: mail");
});

const NUEVAS = ["apellido", "dni", "cuit", "fuente"];
test("los enlaces del README se reconocen", async () => {
  const enlaces = [...(await readFile("README.md", "utf8")).matchAll(/^\| ([^|]+) \| `https:\/\/wa\.me\/NUMERO\?text=([^`]+)` \|$/gm)];
  expect(enlaces.map(([, donde, t]) => [donde, fuenteDe(decodeURIComponent(t!))])).toEqual(
    [["Página web", "Página web"], ["Catálogo (es el que ya usa su botón)", "Catálogo online"], ["Instagram", "Instagram"], ["Facebook", "Facebook"], ["Google", "Google"]]);
  for (const t of ["hola quiero hacer una consulta sobre el catering", "Hola! Acabo de enviar un presupuesto desde la web de Food Connection"]) expect(fuenteDe(t)).toBe("Catálogo online");
  expect(fuenteDe("Hola! | Quisiera consultar el precio de las PROMOS FAMILIARES | Muchas Gracias")).toBe("Página web");
  for (const t of ["Hola, precio?", "hacen catering?", "¿tienen instagram?", "vi la página"]) expect(fuenteDe(t)).toBeUndefined();
});

test("WhatsApp: el origen sale del anuncio, del botón o de lo que cuenta el cliente", async () => {
  const fuente = async () => (await filas("contactos"))[0].fuente;
  const limpiar = () => db.query("delete from contactos");
  guion = [texto("¡Hola!"), texto("¡Hola!")];
  const deAnuncio = { ...msj("quiero info"), referral: { source_url: "https://fb.me/abc", source_id: "1", source_type: "ad", headline: "Promo Navidad", ctwa_clid: "x" } };
  await llega([deAnuncio]);
  await llega([deAnuncio]); // repetido por Meta
  expect(await fuente()).toBe("Anuncio de Facebook o Instagram");
  expect((await filas("actividad")).map((a) => a.texto)).toEqual(['Escribió desde un anuncio: "Promo Navidad"\nhttps://fb.me/abc']);
  await llega([msj("¡Hola! Vengo del catálogo de Food Connection.")]); // ya tenía origen
  expect(await fuente()).toBe("Anuncio de Facebook o Instagram");

  await limpiar();
  guion = [texto("¡Hola!")];
  await llega([{ ...msj("Hola"), referral: { source_url: 5 } }]); // algo raro no frena el mensaje
  expect(enviados).not.toHaveLength(0);
  expect(await fuente()).toBeNull();

  await limpiar();
  guion = [texto("¡Hola!"), usar("guardar_datos", { origen: "Recomendación" }), texto("¡Qué bueno!")];
  await llega([msj("Hola")]);
  expect(await fuente()).toBeNull();
  await llega([msj("me los recomendó una amiga")]);
  expect(await fuente()).toBe("Recomendación");

  // Quien ya estaba en la base pudo llegar por otro lado: no se supone.
  await limpiar();
  await guardarContacto(db, { nombre: "Ana", telefono: "549111" }, "manual");
  guion = [texto("¡Hola!")];
  await llega([msj("¡Hola! Vengo de Instagram.")]);
  expect(await fuente()).toBeNull();
});

test("una base en uso se pone al día sin perder nada", async () => {
  // Como estaba antes: sin las columnas ni la tabla nuevas.
  await db.query("drop table propiedades, cambios, actividad");
  await db.query("alter table usuarios drop column rol");
  for (const t of ["contactos", "consultas", "productos"]) await db.query(`alter table ${t} drop column propiedades`);
  await db.query("drop table rubros cascade");
  for (const c of NUEVAS) await db.query(`alter table contactos drop column ${c}`);
  await db.query("alter table contactos drop column tipo");
  await db.query("alter table consultas drop column tipo");
  await db.query("insert into contactos (nombre, email, origen) values ('Vieja', 'vieja@x.com', 'manual')");
  await db.query("insert into consultas (contacto_id, categoria, responsable, resumen, total, origen, estado, confirmado_por, confirmado_en) select id, 'pedido', 'luca', 'Algo', 1520, 'manual', 'confirmada', 'Agus', now() from contactos");
  const [contactos, consultas, productos] = [await filas("contactos"), await filas("consultas"), await filas("productos")];
  for (const t of ["contactos", "consultas"]) {
    await db.query(`alter table ${t} drop constraint ${t}_origen_check`);
    await db.query(`alter table ${t} add constraint ${t}_origen_check check (origen in ('manual', 'planilla', 'whatsapp', 'formulario'))`);
  }
  await Promise.all([actualizarTablas(db), actualizarTablas(db)]);
  expect(await filas("contactos")).toEqual(contactos.map((c) => ({ ...c, tipo: null, propiedades: {}, ...Object.fromEntries(NUEVAS.map((x) => [x, null])) })));
  expect(await filas("consultas")).toEqual(consultas.map((c) => ({ ...c, tipo: null, propiedades: {} })));
  expect(await filas("productos")).toEqual(productos.map((p) => ({ ...p, propiedades: {} })));
  expect(new Set(await rubros(db))).toEqual(new Set(productos.map((p) => p.rubro)));
  expect((await historia(db, contactos[0].id)).map((h) => h.tipo).sort()).toEqual(["alta", "estado", "pedido"]);
});

test("mover, deshacer, cambiar de cliente y eliminar un pedido", async () => {
  const ana = (await guardarContacto(db, { nombre: "Ana", telefono: "549111", tipo: "empresa" }, "manual")).id;
  const beto = (await guardarContacto(db, { nombre: "Béto", telefono: "549112" }, "manual")).id;
  const id = await crearConsulta(db, { contacto: ana, categoria: "pedido", responsable: "luca", resumen: "Pernil", total: 1500, origen: "manual" });
  expect((await tablero(db))[0]).toMatchObject({ tipo: "empresa" });

  await cambiarEstado(db, id, "confirmada", "Luca");
  await db.query("update consultas set confirmado_en = '2026-12-01T12:00:00Z'");
  const m = await cambiarEstado(db, id, "perdida", "Nico");
  expect(await cambiarEstado(db, id, "perdida", "Nico")).toBeUndefined(); // ya estaba ahí
  expect((await tablero(db))[0]).toMatchObject({ estado: "perdida", confirmado_por: null });
  expect(await deshacerMovimiento(db, m!, "Luca")).toBe(true);
  expect((await tablero(db))[0]).toMatchObject({ estado: "confirmada", confirmado_por: "Luca", confirmado_en: new Date("2026-12-01T12:00:00Z") });
  expect(await deshacerMovimiento(db, m!, "Luca")).toBe(false);
  expect((await ventasDe("periodo=otro&desde=2026-12-01&hasta=2026-12-01")).cifras.get("tipo:empresa")).toMatchObject({ valor: 1500 });

  await anotar(db, { contacto: beto, tipo: "nota", autor: "Agus", texto: "Llamar" });
  await cambiarCliente(db, id, beto, "Agus");
  expect(await consultasDe(db, ana)).toHaveLength(0);
  expect((await historia(db, beto)).map((h) => h.tipo).sort()).toEqual(["alta", "cambio", "estado", "nota", "pedido"]);
  expect((await buscarContactos(db, "BETO", "", 1)).map((c) => c.id)).toEqual([beto]);
  expect(await buscarContactos(db, "%", "", 1)).toEqual([]);

  await borrarConsulta(db, id, "Agus");
  expect(await tablero(db)).toEqual([]);
  expect((await ventasDe("periodo=otro&desde=2026-12-01&hasta=2026-12-01")).actual.pedidos.valor).toBe(0);
  expect((await historia(db, beto)).find((h) => h.texto.startsWith("Eliminó"))?.texto).toBe('Eliminó el pedido "Pernil" de $1.500');
});

test("filtra por fecha de creación, con la hora de Buenos Aires y también lo cerrado hace mucho", async () => {
  const ana = (await guardarContacto(db, { telefono: "549111" }, "manual")).id;
  const id = await crearConsulta(db, { contacto: ana, categoria: "pedido", responsable: "luca", resumen: "x", origen: "manual" });
  await db.query("update consultas set estado = 'entregada', creado = '2026-06-11T01:00:00Z', actualizado = '2026-06-11T01:00:00Z' where id = $1", [id]);
  expect(await tablero(db)).toHaveLength(0);
  expect(await tablero(db, "2026-06-10", "2026-06-10")).toHaveLength(1);
  expect(await tablero(db, "2026-06-11")).toHaveLength(0);
});

test("rubros: agregar, renombrar y eliminar sin perder productos", async () => {
  const de = async (r: string) => (await todosLosProductos(db)).filter((p) => p.rubro === r).length;
  const total = (await filas("productos")).length;
  const [uno, dos] = await rubros(db) as [string, string];
  const [enUno, enDos] = [await de(uno), await de(dos)];
  expect(await crearRubro(db, "Desayunos")).toBe(true);
  expect(await crearRubro(db, "desayunos")).toBe(false);
  expect((await rubros(db)).at(-1)).toBe("Desayunos");
  expect(await renombrarRubro(db, uno, dos.toUpperCase(), "Agus")).toBe(false);
  expect(await renombrarRubro(db, uno, "Otro nombre", "Agus")).toBe(true);
  expect(await de("Otro nombre")).toBe(enUno);
  await expect(borrarRubro(db, "Otro nombre", null, "Agus")).rejects.toMatchObject({ code: "23503" }); // tiene productos
  await expect(borrarRubro(db, "Otro nombre", { pasarA: "No existe" }, "Agus")).rejects.toMatchObject({ code: "23503" });
  expect(await de("Otro nombre")).toBe(enUno);
  await borrarRubro(db, "Otro nombre", { pasarA: dos }, "Agus");
  expect(await de(dos)).toBe(enUno + enDos);
  await borrarRubro(db, "Desayunos", null, "Agus");
  expect(await filas("productos")).toHaveLength(total);
  await borrarRubro(db, dos, "eliminar", "Agus");
  expect(await filas("productos")).toHaveLength(total - enUno - enDos);
  // Volver a preparar la base no trae de vuelta lo eliminado.
  await crearTablas(db);
  expect(await filas("productos")).toHaveLength(total - enUno - enDos);
});

test("clientes: apellido, DNI, CUIT y origen, completos o no", async () => {
  expect([normalizarDni("30.123.456"), normalizarDni("123")]).toEqual(["30123456", undefined]);
  expect([normalizarCuit("30-71234567-1"), normalizarCuit("30-71234567-2"), normalizarCuit("20123")]).toEqual(["30712345671", undefined, undefined]);
  await importarContactos(db, "Nombre;Apellido;Celular;DNI;CUIT;Origen\nAna;Pérez;11 1234-5678;30.123.456;30-71234567-1;Instagram\nBeto;;11 1234-5679;1;1;");
  expect(await filas("contactos")).toMatchObject([
    { nombre: "Ana", apellido: "Pérez", dni: "30123456", cuit: "30712345671", fuente: "Instagram", origen: "planilla" }, { nombre: "Beto", apellido: null, dni: null, cuit: null }]);
  for (const q of ["ana perez", "30.123.456", "30-71234567-1"]) expect((await buscarContactos(db, q, "", 1)).map((c) => c.nombre)).toEqual(["Ana Pérez"]);
  expect(await buscarContactos(db, "", "instagram", 1)).toHaveLength(1);
  // "Ana Pérez" ya cargada con todo en el nombre: el apellido no se repite.
  await guardarContacto(db, { nombre: "Eva Ruiz", telefono: "5491112340000" }, "manual");
  await guardarContacto(db, { nombre: "Eva", apellido: "Ruiz", telefono: "5491112340000" }, "planilla");
  expect((await buscarContactos(db, "eva", "", 1))[0]!.nombre).toBe("Eva Ruiz");
});

test("con total arranca en Presupuestada y sin total en Nueva, sin duplicarse", async () => {
  const { id: contacto } = await guardarContacto(db, { nombre: "Ana", telefono: "5491112345678" }, "manual");
  const cargar = (origen: "manual" | "whatsapp", total?: number) =>
    crearConsulta(db, { contacto, categoria: "pedido", responsable: "luca", resumen: "x", origen, total });
  const etapa = async (id: string) => (await filas("consultas")).find((c) => String(c.id) === id).estado;
  expect(await etapa(await cargar("manual", 1500))).toBe("presupuestada");
  await db.query("delete from consultas");
  const id = await cargar("whatsapp");
  expect(await etapa(id)).toBe("nueva");
  // La IA lo cotiza después: es el mismo pedido, y sigue siéndolo si el cliente vuelve a escribir.
  expect(await cargar("whatsapp", 2000)).toBe(id);
  expect(await etapa(id)).toBe("presupuestada");
  expect(await cargar("whatsapp")).toBe(id);
  expect(await etapa(id)).toBe("presupuestada");
  // Si una persona ya lo movió, lo nuevo entra aparte y no lo toca.
  await cambiarEstado(db, id, "nueva", "Luca");
  await cambiarEstado(db, id, "presupuestada", "Luca");
  const otro = await cargar("whatsapp", 9000);
  expect(otro).not.toBe(id);
  expect((await filas("consultas")).find((c) => String(c.id) === id).total).toBe(2000);
});

test("alergias y reclamos no son tipos de pedido, pero los que hay conservan el suyo", () => {
  expect(Object.keys(tiposDePedido())).not.toEqual(expect.arrayContaining(["reclamo"]));
  expect(tiposDePedido()).not.toHaveProperty("alergia_o_celiaquia");
  expect(tiposDePedido("reclamo")).toMatchObject({ reclamo: "Reclamo", pedido: "Pedido", comprobante_o_pago: "Pago o comprobante" });
});

const AGUS = { autor: "Agus", origen: "panel" } as const;
const cambiosEn = async (objeto: "cliente" | "pedido" | "producto", id: string) =>
  (await cambiosDe(db, objeto, id)).map(({ campo, anterior, nuevo, autor, origen }) => [campo, anterior, nuevo, autor, origen]);

test("historial: guarda antes, después, quién y desde dónde, y nada si no cambió", async () => {
  const contacto = (await guardarContacto(db, { nombre: "Ana", telefono: "5491112345678" }, "manual", "Agus")).id;
  expect(await cambiosEn("cliente", contacto)).toEqual([["alta", null, null, "Agus", "panel"]]);
  const linea = { id: "a", nombre: "Pernil", cantidad: 1, precio: 1000, subtotal: 1000 };
  const id = await crearConsulta(db, { contacto, categoria: "pedido", responsable: "luca", resumen: "x", origen: "manual", autor: "Agus", pedido: { medio_pago: "efectivo", detalle: [linea], total: 1000 } });
  const productos = (d: object[], total: number) =>
    cambiar(db, "consultas", "id = $1", "detalle = $2::jsonb, total = $3, actualizado = now()", [id, JSON.stringify(d), total], { autor: "Luca", origen: "panel" });
  await productos([linea], 1000);
  expect(await cambiosEn("pedido", id)).toHaveLength(1);
  const dos = { ...linea, cantidad: 2, subtotal: 2000 };
  await productos([dos], 2000);
  expect((await cambiosEn("pedido", id)).slice(0, 2).sort()).toEqual([["detalle", [linea], [dos], "Luca", "panel"], ["total", 1000, 2000, "Luca", "panel"]]);
  expect(leerCambio((await cambiosDe(db, "pedido", id)).find((c) => c.campo === "detalle")!).lineas).toEqual(["Pernil: de 1 a 2"]);
});

test("historial: el cambio y su registro se guardan juntos o no se guarda ninguno", async () => {
  const ana = (await guardarContacto(db, { nombre: "Ana", telefono: "549111" }, "manual")).id;
  await guardarContacto(db, { nombre: "Beto", telefono: "549112" }, "manual");
  await expect(cambiar(db, "contactos", "id = $1", "telefono = $2", [ana, "549112"], AGUS)).rejects.toMatchObject({ code: "23505" });
  // Si lo que falla es el registro, el dato tampoco cambia.
  await expect(cambiar(db, "contactos", "id = $1", "nombre = $2", [ana, "Eva"], { autor: "Agus", origen: "otro" as "panel" })).rejects.toMatchObject({ code: "23514" });
  await expect(cargar(db, "contactos", "insert into contactos (nombre, origen) values ($1, 'manual')", ["Eva"], { autor: "Agus", origen: "otro" as "panel" })).rejects.toMatchObject({ code: "23514" });
  expect((await filas("contactos")).map((c) => c.nombre).sort()).toEqual(["Ana", "Beto"]);
  expect(await cambiosEn("cliente", ana)).toHaveLength(1);
});

test("historial: mover y deshacer quedan los dos, y cambiar de cliente muestra los nombres", async () => {
  const ana = (await guardarContacto(db, { nombre: "Ana", telefono: "549111" }, "manual")).id;
  const beto = (await guardarContacto(db, { nombre: "Beto", telefono: "549112" }, "manual")).id;
  const id = await crearConsulta(db, { contacto: ana, categoria: "pedido", responsable: "luca", resumen: "x", origen: "manual" });
  const m = await cambiarEstado(db, id, "perdida", "Luca");
  expect(await deshacerMovimiento(db, m!, "Nico")).toBe(true);
  await cambiarCliente(db, id, beto, "Agus");
  expect(await cambiosEn("pedido", id)).toEqual([
    ["contacto_id", "Ana", "Beto", "Agus", "panel"], ["estado", "perdida", "nueva", "Nico", "panel"], ["estado", "nueva", "perdida", "Luca", "panel"], ["alta", null, null, "Equipo", "panel"],
  ]);
  await db.query("delete from contactos where id = $1", [ana]);
  expect((await cambiosEn("pedido", id))[0]).toEqual(["contacto_id", "Cliente eliminado", "Beto", "Agus", "panel"]);
  await borrarConsulta(db, id, "Agus");
  expect(await cambiosEn("pedido", id)).toEqual([]);
});

test("historial: lo que hacen la IA, la web y la planilla dice de dónde vino", async () => {
  const contacto = (await guardarContacto(db, { telefono: "5491112345678" }, "formulario")).id;
  await guardarContacto(db, { nombre: "Ana", telefono: "5491112345678" }, "planilla", "Agus");
  await completarDatos(db, contacto, { email: "ANA@x.com" });
  expect(await cambiosEn("cliente", contacto)).toEqual([
    ["email", null, "ana@x.com", "IA", "ia"], ["nombre", null, "Ana", "Agus", "planilla"], ["alta", null, null, "Formulario web", "web"],
  ]);
  const c = { contacto, responsable: "luca", origen: "whatsapp" } as const;
  const id = await crearConsulta(db, { ...c, categoria: "pedido", resumen: "x", total: 1000 });
  expect(await crearConsulta(db, { ...c, categoria: "pedido", resumen: "y", total: 1500 })).toBe(id);
  expect(await crearConsulta(db, { ...c, categoria: "comprobante_o_pago", resumen: "Pagué" })).toBe(id);
  expect((await cambiosEn("pedido", id)).filter(([campo]) => campo !== "resumen")).toEqual([
    ["estado", "presupuestada", "esperando_pago", "IA", "ia"], ["total", 1000, 1500, "IA", "ia"], ["alta", null, null, "IA", "ia"],
  ]);
  expect((await historia(db, contacto)).filter((h) => h.tipo === "estado")).toEqual([]); // actividad sigue solo con lo que movió una persona
});

test("historial: los productos y el cambio de nombre de un rubro", async () => {
  const [rubro] = await rubros(db) as [string];
  const p = (await todosLosProductos(db)).find((x) => x.rubro === rubro)!;
  await cambiar(db, "productos", "id = $1", "transferencia = $2", [p.id, 777], AGUS);
  await renombrarRubro(db, rubro, "Otro nombre", "Agus");
  await renombrarRubro(db, "Otro nombre", "Otro nombre", "Agus");
  expect(await cambiosEn("producto", p.id)).toEqual([["rubro", rubro, "Otro nombre", "Agus", "panel"], ["transferencia", p.transferencia, 777, "Agus", "panel"]]);
});

test("propiedades: se suman a la base que ya está publicada, sin tocar el historial", async () => {
  const contacto = (await guardarContacto(db, { nombre: "Ana", telefono: "549111" }, "manual")).id;
  await db.query("drop table propiedades, propiedades_sistema");
  await db.query("alter table usuarios drop column rol");
  for (const t of ["contactos", "consultas", "productos"]) await db.query(`alter table ${t} drop column propiedades`);
  const [antes, cambios] = [await filas("contactos"), await filas("cambios")];
  await actualizarTablas(db);
  expect(await filas("contactos")).toEqual(antes.map((c) => ({ ...c, propiedades: {} })));
  expect(await filas("cambios")).toEqual(cambios);
  await cambiar(db, "contactos", "id = $1", "notas = $2", [contacto, "Hola"], AGUS);
  expect(await cambiosEn("cliente", contacto)).toHaveLength(2);
});

const propiedad = async (tipo: TipoPropiedad, mas: object = {}) => {
  const id = await crearPropiedad(db, { objeto: "cliente", etiqueta: "Dato", tipo, grupo: "", opciones: [], obligatoria: false, ...mas });
  return (await Promise.all((["cliente", "pedido", "producto"] as const).map((o) => propiedadesDe(db, o, true)))).flat().find((p) => p.id === id)!;
};

test("propiedades: las del sistema son las columnas de cada tabla y sus nombres no se pueden usar", async () => {
  const internas = ["id", "creado", "actualizado", "orden", "propiedades", "procesando_hasta", "pausado_hasta", "derivado_a", "aviso_enviado", "bsuid"];
  for (const [objeto, tabla] of [["cliente", "contactos"], ["pedido", "consultas"], ["producto", "productos"]] as const) {
    const { rows } = await db.query<{ c: string }>("select column_name as c from information_schema.columns where table_name = $1 and table_schema = 'public'", [tabla]);
    expect(rows.map((x) => x.c).filter((c) => !internas.includes(c)).sort()).toEqual(DEL_SISTEMA[objeto].map((p) => p.nombre).sort());
  }
  await expect(propiedad("texto", { etiqueta: "Notas" })).rejects.toThrow("ya es una propiedad del sistema");
  await expect(propiedad("texto", { etiqueta: "Notas", nombre: "Mis Notas" })).rejects.toBeInstanceOf(NoValido);
  expect(await propiedad("texto", { etiqueta: "¿Cómo pagó?" })).toMatchObject({ nombre: "como_pago", grupo: "Otros datos", orden: 1 });
  await expect(propiedad("fecha", { etiqueta: "Como pago" })).rejects.toThrow("Ya hay una propiedad");
});

test("propiedades: valida cada tipo", async () => {
  const opciones = [{ valor: "a", etiqueta: "A" }, { valor: "b", etiqueta: "B" }, { valor: "c", etiqueta: "C", archivada: true }];
  const de = (tipo: TipoPropiedad, mas = {}): Propiedad => ({ id: "1", objeto: "cliente", nombre: "x", etiqueta: "X", tipo, grupo: "", opciones, obligatoria: false, orden: 1, archivada: false, ...mas });
  const bien: [TipoPropiedad, string, Valor | undefined][] = [
    ["texto", " hola ", "hola"], ["numero", "1.234,5", 1234.5], ["numero", "-3", -3], ["moneda", "$ 12.500", 12500], ["moneda", "0", 0], ["fecha", "2027-01-31", "2027-01-31"],
    ["si_no", "no", false], ["seleccion", "a", "a"], ["multiple", "b,a,b", ["b", "a"]], ["multiple", "", undefined],
  ];
  for (const [tipo, crudo, valor] of bien) expect(validar(de(tipo), crudo)).toEqual(valor);
  const mal: [TipoPropiedad, unknown][] = [
    ["texto", "x".repeat(301)], ["numero", "1.5"], ["numero", "doce"], ["moneda", "10,50"], ["moneda", "-5"], ["moneda", "3000000000"], ["fecha", "2027-02-31"], ["si_no", "quizás"],
    ["seleccion", "z"], ["seleccion", "c"], ["multiple", "a,z"], ["texto", { a: 1 }],
  ];
  for (const [tipo, crudo] of mal) expect(() => validar(de(tipo), crudo), `${tipo} ${crudo}`).toThrow(NoValido);
  expect(validar(de("multiple"), "a,c", ["c"])).toEqual(["a", "c"]); // una opción archivada queda si ya estaba
  expect(() => validar(de("texto", { obligatoria: true }), " ")).toThrow("es obligatorio");
});

test("propiedades: editar, ordenar y archivar no toca lo cargado", async () => {
  const p = await propiedad("seleccion", { etiqueta: "Zona", opciones: [{ etiqueta: "Norte" }, { etiqueta: "Sur" }] });
  expect(p.opciones).toEqual([{ valor: "norte", etiqueta: "Norte" }, { valor: "sur", etiqueta: "Sur" }]);
  const ana = (await guardarContacto(db, { nombre: "Ana", telefono: "549111", propiedades: { zona: "norte" } }, "manual")).id;
  const datos = { etiqueta: "Zona de envío", grupo: "Envíos", obligatoria: true };
  await expect(editarPropiedad(db, p.id, { ...datos, opciones: [{ valor: "norte", etiqueta: "Norte" }] })).rejects.toBeInstanceOf(NoValido); // no se puede borrar una opción
  await editarPropiedad(db, p.id, { ...datos, nombre: "otro", tipo: "texto", opciones: [{ valor: "norte", etiqueta: "Zona norte", archivada: true }, { valor: "sur", etiqueta: "Sur" }, { etiqueta: "Norte" }] });
  expect((await propiedadesDe(db, "cliente"))[0]).toMatchObject({
    nombre: "zona", tipo: "seleccion", etiqueta: "Zona de envío", obligatoria: true, opciones: [{ valor: "norte", etiqueta: "Zona norte", archivada: true }, { valor: "sur" }, { valor: "norte_2" }],
  });
  const q = await propiedad("texto", { etiqueta: "Barrio" });
  await ordenarPropiedades(db, "cliente", [q.id, p.id]);
  expect((await propiedadesDe(db, "cliente")).map((x) => x.nombre)).toEqual(["barrio", "zona"]);
  await archivarPropiedad(db, p.id, true);
  expect((await propiedadesDe(db, "cliente")).map((x) => x.nombre)).toEqual(["barrio"]);
  await expect(cambiarValor(db, "cliente", ana, "zona", "sur", AGUS)).rejects.toBeInstanceOf(NoValido);
  expect((await filas("contactos"))[0].propiedades).toEqual({ zona: "norte" });
});

test("propiedades del sistema: se suma su tabla a la base publicada sin tocar lo cargado", async () => {
  await propiedad("texto", { etiqueta: "Barrio" });
  await guardarContacto(db, { nombre: "Ana", telefono: "549111", propiedades: { barrio: "Boedo" } }, "manual");
  await db.query("drop table propiedades_sistema");
  const antes = [await filas("contactos"), await filas("propiedades"), await filas("cambios"), await filas("productos")];
  await Promise.all([actualizarTablas(db), actualizarTablas(db)]);
  expect([await filas("contactos"), await filas("propiedades"), await filas("cambios"), await filas("productos")]).toEqual(antes);
  expect((await db.query("select * from propiedades_sistema")).rows).toEqual([]);
});

const editar = (objeto: "cliente" | "pedido" | "producto", nombre: string, mas: object = {}) =>
  editarDelSistema(db, objeto, nombre, { etiqueta: DEL_SISTEMA[objeto].find((p) => p.nombre === nombre)!.etiqueta, grupo: "", opciones: [], obligatoria: false, ...mas });
const una = async (objeto: "cliente" | "pedido" | "producto", nombre: string) => (await delSistema(db, objeto)).find((p) => p.nombre === nombre)!;

test("propiedades del sistema: se cambia cómo se ven, y lo cargado y la IA siguen igual", async () => {
  const tipo = Object.entries(DEL_SISTEMA.pedido.find((p) => p.nombre === "categoria")!.opciones!).map(([valor, etiqueta]) => ({ valor, etiqueta: valor === "pedido" ? "Catálogo" : etiqueta }));
  await editar("pedido", "categoria", { etiqueta: "Qué pide", opciones: tipo, grupo: "Lo básico", obligatoria: false });
  const p = await una("pedido", "categoria");
  expect(p).toMatchObject({ etiqueta: "Qué pide", grupo: "Lo básico", tipo: "Selección única", obligatoria: true, distintas: { pedido: "Catálogo" }, opciones: { pedido: "Catálogo", viandas: "Viandas" } });
  const textos = textosDe(await delSistema(db, "pedido"));
  expect([textos.etiqueta("categoria", "Tipo"), textos.etiqueta("tipo", "Tipo"), textos.opciones("entrega", { envio: "Envío" })]).toEqual(["Qué pide", "Tipo", { envio: "Envío" }]);
  expect(leerCambio({ campo: "categoria", anterior: "viandas", nuevo: "pedido" }, [], await delSistema(db, "pedido"))).toEqual({ etiqueta: "Qué pide", anterior: "Viandas", nuevo: "Catálogo" });
  expect(leerCambio({ campo: "activo", anterior: true, nuevo: false })).toEqual({ etiqueta: "Estado", anterior: "Se ofrece", nuevo: "No se ofrece" });
  const contacto = (await guardarContacto(db, { nombre: "Ana", telefono: "549111" }, "manual")).id;
  await crearConsulta(db, { contacto, categoria: "pedido", responsable: "luca", resumen: "x", origen: "manual", total: 1000 });
  await db.query("update consultas set estado = 'confirmada', confirmado_en = now()");
  const [grupo] = (await leerVentas(db, new URLSearchParams())).grupos;
  expect([grupo!.titulo, grupo!.cifras.map((c) => [c.clave, c.nombre])]).toEqual(["Qué pide", [["categoria:pedido", "Catálogo"]]]);
  expect(tiposDePedido()).toMatchObject({ pedido: "Pedido" }); // lo que usa la IA
  await restaurarDelSistema(db, "pedido", "categoria");
  expect(await una("pedido", "categoria")).toMatchObject({ etiqueta: "Tipo de pedido", grupo: "Detalle", distintas: {}, cambiada: undefined });
});

test("propiedades del sistema: no se rompe lo que la app necesita", async () => {
  await expect(editarDelSistema(db, "pedido", "inventada", { etiqueta: "x", grupo: "", opciones: [], obligatoria: false })).rejects.toThrow("no existe");
  await expect(editar("pedido", "entrega", { opciones: [{ valor: "retiro", etiqueta: "Retira" }] })).rejects.toThrow("no agregar ni quitar");
  await expect(editar("pedido", "entrega", { opciones: [{ valor: "retiro", etiqueta: "Va" }, { valor: "envio", etiqueta: "va" }] })).rejects.toThrow("repetida");
  await expect(editar("cliente", "email", { etiqueta: " " })).rejects.toThrow("Falta el nombre");
  await editar("pedido", "estado", { etiqueta: "Paso", grupo: "Otro", obligatoria: true, opciones: [{ valor: "nueva", etiqueta: "Cualquiera" }] });
  expect(await una("pedido", "estado")).toMatchObject({ etiqueta: "Paso", grupo: undefined, obligatoria: false, opciones: { nueva: "Nueva" } });
  await editar("cliente", "nombre", { obligatoria: false });
  expect((await una("cliente", "nombre")).obligatoria).toBe(true);
  await editar("cliente", "fuente", { opciones: [{ etiqueta: "TikTok" }, { etiqueta: "Google" }] });
  expect((await una("cliente", "fuente")).sugerencias).toEqual(["TikTok", "Google"]);
});

test("propiedades del sistema: lo obligatorio se exige solo a mano, y solo cuando corresponde", async () => {
  for (const n of ["email", "cuit"]) await editar("cliente", n, { obligatoria: true });
  await editar("pedido", "direccion", { obligatoria: true });
  const [cliente, pedido] = [await delSistema(db, "cliente"), await delSistema(db, "pedido")];
  expect(faltaCargar(cliente, { nombre: "Ana", tipo: "particular" })?.nombre).toBe("email");
  expect(faltaCargar(cliente, { email: "a@x.com", tipo: "particular" })).toBeUndefined();
  expect(faltaCargar(cliente, { email: "a@x.com", tipo: "empresa", cuit: null })?.nombre).toBe("cuit");
  expect([faltaCargar(pedido, { entrega: "retiro" }), faltaCargar(pedido, { entrega: "envio" })?.nombre]).toEqual([undefined, "direccion"]);
  expect([noSeVacia(cliente, "email", null)?.nombre, noSeVacia(cliente, "email", "a@x.com"), noSeVacia(cliente, "cuit", null), noSeVacia(cliente, "dni", null)]).toEqual(["email", undefined, undefined, undefined]);
  expect((await importarContactos(db, "Nombre;Celular\nAna;11 1234-5678")).nuevos).toBe(1);
});

test("propiedades del sistema: se ordenan junto con las del equipo", async () => {
  const barrio = await propiedad("texto", { etiqueta: "Barrio", grupo: "Datos" });
  const orden = async () => enFicha(await delSistema(db, "cliente"), await propiedadesDe(db, "cliente"));
  const antes = await orden();
  expect(antes.map((p) => p.nombre).at(-1)).toBe("barrio");
  await ordenarPropiedades(db, "cliente", [barrio.id, ...antes.slice(0, -1).map((p) => p.id), "sistema.origen", "sistema.inventada"]);
  expect((await orden()).map((p) => p.nombre)).toEqual(["barrio", ...antes.slice(0, -1).map((p) => p.nombre)]);
  expect((await db.query<{ nombre: string }>("select nombre from propiedades_sistema")).rows.map((p) => p.nombre)).not.toContain("inventada");
  await editar("cliente", "email", { etiqueta: "Correo" });
  expect((await orden())[4]).toMatchObject({ nombre: "email", etiqueta: "Correo" }); // editar no cambia el lugar
  expect((await propiedad("texto", { etiqueta: "Zona" })).orden).toBeGreaterThan(10);
});

test("propiedades: guarda el valor y lo registra en el historial", async () => {
  await propiedad("multiple", { etiqueta: "Gustos", opciones: [{ etiqueta: "Dulce" }, { etiqueta: "Salado" }] });
  await propiedad("moneda", { etiqueta: "Tope" });
  const ana = (await guardarContacto(db, { nombre: "Ana", telefono: "549111" }, "manual")).id;
  await cambiarValor(db, "cliente", ana, "gustos", "dulce", AGUS);
  await cambiarValor(db, "cliente", ana, "tope", "5.000", AGUS);
  await cambiarValor(db, "cliente", ana, "gustos", "dulce", AGUS); // igual: no se registra
  await cambiarValor(db, "cliente", ana, "gustos", "", AGUS);
  expect((await filas("contactos"))[0].propiedades).toEqual({ tope: 5000 });
  expect((await cambiosEn("cliente", ana)).slice(0, -1)).toEqual([
    ["propiedades.gustos", ["dulce"], null, "Agus", "panel"], ["propiedades.tope", null, 5000, "Agus", "panel"], ["propiedades.gustos", null, ["dulce"], "Agus", "panel"],
  ]);
  expect(leerCambio((await cambiosDe(db, "cliente", ana))[0]!, await propiedadesDe(db, "cliente"))).toEqual({ etiqueta: "Gustos", anterior: "Dulce", nuevo: undefined });
});

test("propiedades: lo obligatorio se exige solo en la carga manual", async () => {
  for (const objeto of ["cliente", "pedido"]) await propiedad("texto", { objeto, etiqueta: "Barrio", obligatoria: true });
  await expect(validarCarga(db, "cliente", {})).rejects.toThrow('"Barrio" es obligatorio.');
  expect(await validarCarga(db, "cliente", { barrio: "Boedo", inventada: "x" })).toEqual({ barrio: "Boedo" });
  expect((await importarContactos(db, "Nombre;Celular\nAna;11 1234-5678")).nuevos).toBe(1);
  const { id: contacto } = (await filas("contactos"))[0];
  await crearConsulta(db, { contacto, categoria: "pedido", responsable: "luca", resumen: "x", origen: "whatsapp" });
  expect((await recibirPedidoWeb({ nombre: "Beto", telefono: "1144445555", email: "", fecha: "", entrega: "retiro", comentarios: "", medio_pago: "efectivo", items: [{ id: (await leerCatalogo(db)).find((p) => !p.lote)!.id, cantidad: 1 }] }, { db })).ok).toBe(true);
  expect(await filas("consultas")).toMatchObject([{ propiedades: {} }, { propiedades: {} }]);
  // La IA no las ve: ni el catálogo ni la ficha que recibe las traen.
  expect(Object.keys((await leerCatalogo(db))[0]!)).not.toContain("propiedades");
});

test("propiedades: cargar a mano un cliente que ya estaba completa lo que falta sin pisar", async () => {
  const ana = (await guardarContacto(db, { nombre: "Ana", telefono: "549111", propiedades: { a: "vieja" } }, "manual")).id;
  expect(await guardarContacto(db, { nombre: "Ana", telefono: "549111", propiedades: { a: "nueva", b: 1 } }, "manual")).toEqual({ id: ana, nuevo: false });
  expect((await filas("contactos"))[0].propiedades).toEqual({ a: "vieja", b: 1 });
});

test("propiedades: filtran igual en el servidor y en la pantalla", async () => {
  const opciones = [{ etiqueta: "Norte" }, { etiqueta: "Sur" }];
  await propiedad("texto", { etiqueta: "Barrio" });
  await propiedad("numero", { etiqueta: "Puntos" });
  await propiedad("fecha", { etiqueta: "Alta comercial" });
  await propiedad("si_no", { etiqueta: "Frecuente" });
  await propiedad("seleccion", { etiqueta: "Zona", opciones });
  await propiedad("multiple", { etiqueta: "Zonas", opciones });
  const valores: Record<string, Valor>[] = [
    { barrio: "Núñez 100%", puntos: 9, alta_comercial: "2026-12-01", frecuente: true, zona: "norte", zonas: ["norte", "sur"] },
    { barrio: "Boedo", puntos: 10.5, alta_comercial: "2026-12-31", frecuente: false, zona: "sur", zonas: ["sur"] },
    {},
  ];
  for (const [i, propiedades] of valores.entries()) await guardarContacto(db, { nombre: String(i), telefono: `54911${i}`, propiedades }, "manual");
  const propiedades = await propiedadesDe(db, "cliente");
  const casos: [string, string, number[]][] = [
    ["barrio", "nunez", [0]], ["barrio", "%", [0]], ["barrio", "-", [2]], ["puntos", "10..", [1]], ["puntos", "..9", [0]], ["puntos", "9..10,5", [0, 1]], ["puntos", "x..", [0, 1, 2]],
    ["alta_comercial", "2026-12-02..2026-12-31", [1]], ["alta_comercial", "..2026-12-01", [0]], ["frecuente", "no", [1]], ["frecuente", "si", [0]], ["frecuente", "-", [2]],
    ["zona", "sur", [1]], ["zona", "-", [2]], ["zonas", "sur", [0, 1]], ["zonas", "norte", [0]], ["zonas", "-", [2]], ["zona", "' or 1=1", []],
  ];
  for (const [nombre, filtro, quienes] of casos) {
    const enBase = (await buscarContactos(db, "", "", 1, "", { propiedades, filtros: { [nombre]: filtro } })).map((c) => Number(c.nombre)).sort();
    const p = propiedades.find((x) => x.nombre === nombre)!;
    const enPantalla = valores.flatMap((v, i) => (cumple(p, v[nombre], filtro) ? [i] : []));
    expect([nombre, filtro, enBase, enPantalla]).toEqual([nombre, filtro, quienes, quienes]);
  }
});

test("propiedades: en la descarga va una columna por cada una, con nombres legibles", async () => {
  const zonas = await propiedad("multiple", { etiqueta: "Zonas", opciones: [{ etiqueta: "Norte" }, { etiqueta: "Sur" }] });
  const tope = await propiedad("moneda", { etiqueta: "Tope" });
  const csv = aCsv(paraDescargar([zonas, tope], [{ id: 1, propiedades: {} }, { id: 2, propiedades: { zonas: ["norte", "sur"], tope: 5000, archivada: "x" } }]));
  expect(csv.replace("\uFEFF", "").split("\r\n")).toEqual(["id,zonas,tope", "1,,", '2,"Norte, Sur",5000']);
});

test("permisos: qué puede cada uno", () => {
  const de = (rol: Rol) => (["cargar", "borrar", "ajustes"] as Permiso[]).filter((p) => puede(rol, p));
  expect(Object.keys(ROLES)).toEqual(["administrador", "data_entry", "lector"]);
  expect(de("administrador")).toEqual(["cargar", "borrar", "ajustes"]);
  expect(de("data_entry")).toEqual(["cargar"]);
  expect(de("lector")).toEqual([]);
});

test("permisos: quienes ya usaban la app quedan como administradores, y los nuevos con el suyo", async () => {
  await db.query("alter table usuarios drop column rol");
  await db.query("insert into usuarios (email, nombre, clave) values ('ana@x.com', 'Ana', 'x:y'), ('luca@x.com', 'Luca', 'x:y')");
  const antes = await filas("usuarios");
  await Promise.all([actualizarTablas(db), actualizarTablas(db)]);
  expect(await filas("usuarios")).toEqual(antes.map((u) => ({ ...u, rol: "administrador" })));
  await agregarAlEquipo(db, "sol@x.com", "Sol", "data_entry");
  await actualizarTablas(db);
  expect((await equipo(db)).map((p) => p.rol)).toEqual(["administrador", "administrador", "data_entry"]);
  await expect(db.query("update usuarios set rol = 'otro'")).rejects.toThrow();
});

test("permisos: el cambio vale en el momento y siempre queda un administrador", async () => {
  await crearUsuario(db, "ana@x.com", "Ana", "una-clave-larga", "administrador");
  await crearUsuario(db, "luca@x.com", "Luca", "una-clave-larga", "data_entry");
  const [ana, luca] = (await equipo(db)).map((p) => p.id) as [string, string];
  const token = (await ingresar(db, "luca@x.com", "una-clave-larga"))!;
  expect(await cambiarRol(db, ana, "lector")).toBe(false);
  expect(await quitarDelEquipo(db, ana)).toBe(false);
  expect(await cambiarRol(db, ana, "administrador")).toBe(true);
  expect(await cambiarRol(db, luca, "lector")).toBe(true);
  expect((await usuarioDeSesion(db, token))!.rol).toBe("lector");
  expect(await cambiarRol(db, luca, "administrador")).toBe(true);
  // Los dos a la vez: uno solo puede dejar de serlo.
  expect((await Promise.all([cambiarRol(db, ana, "lector"), quitarDelEquipo(db, luca)])).filter(Boolean)).toHaveLength(1);
  expect((await equipo(db)).filter((p) => p.rol === "administrador")).toHaveLength(1);
});

test("permisos: a quien se saca del equipo se le corta la sesión", async () => {
  await crearUsuario(db, "ana@x.com", "Ana", "una-clave-larga", "administrador");
  await crearUsuario(db, "luca@x.com", "Luca", "una-clave-larga", "lector");
  const token = (await ingresar(db, "luca@x.com", "una-clave-larga"))!;
  expect(await quitarDelEquipo(db, (await equipo(db))[1]!.id)).toBe(true);
  expect(await usuarioDeSesion(db, token)).toBeUndefined();
  expect(await ingresar(db, "luca@x.com", "una-clave-larga")).toBeUndefined();
});

test("permisos: cada acción del panel controla el suyo antes de hacer nada", async () => {
  const PUBLICAS = ["entrar", "preparar", "salir", "enviarPedido"];
  const acciones = (await readFile("app/acciones.ts", "utf8")).split(/^export async function /m).slice(1);
  const control = Object.fromEntries(acciones.map((a) => [
    a.match(/^\w+/)![0],
    a.match(/\{\n  const usuario = await exigirPermiso\("(\w+)"\);\n  if \(usuario\.error !== undefined\) return usuario;\n/)?.[1],
  ]));
  expect(Object.keys(control).filter((n) => !control[n]).sort()).toEqual([...PUBLICAS].sort());
  const con = (p: Permiso) => Object.keys(control).filter((n) => control[n] === p).sort();
  expect(con("borrar")).toEqual(["borrarContacto", "borrarPedido", "borrarProducto", "eliminarRubro"]);
  expect(con("ajustes")).toEqual(["agregarPersona", "agregarPropiedad", "archivar", "cambiarDelSistema", "cambiarPermiso", "cambiarPropiedad", "ordenar", "probarConi", "quitarPersona"]);
});

test("nadie escribe en pedidos, clientes o productos sin dejar registro", async () => {
  const archivos = ["app/acciones.ts", ...(await readdir("src")).map((a) => `src/${a}`)];
  const sueltos: string[] = [];
  for (const a of archivos) {
    const lineas = (await readFile(a, "utf8")).split("\n");
    lineas.forEach((l, i) => {
      if (/\binsert into (contactos|consultas|productos)\b/.test(l) && !/cargar\(/.test(lineas[i - 1]!)) sueltos.push(`${a}: ${l.trim()}`);
      // Lo que la app usa por dentro (turnos, pausa y avisos) no es un dato de la ficha.
      if (/\bupdate (contactos|consultas|productos)\b/.test(l) && !/procesando_hasta|pausado_hasta|aviso_enviado/.test(l)) sueltos.push(`${a}: ${l.trim()}`);
    });
  }
  expect(sueltos).toEqual([]);
});

test("controles de texto", () => {
  expect(montos("$135.000, 120.000 pesos, 135 mil, 90 lucas, 80k, $ 5000 y $1.000,00")).toEqual([135000, 120000, 135000, 90000, 80000, 5000, 1000]);
  expect(montos("Pack para 20 con 60 panes, 2 kg de papas, 1,5 kg, 72 horas, Chacabuco 987")).toEqual([]);
  expect(mencionaAlergia("Soy CELÍACA")).toBe(true);
  expect(pareceConfirmarPago("El pago lo confirma siempre una persona.")).toBe(false);
  expect(pareceConfirmarPago("Pago recibido!")).toBe(true);
});

// ---------- Tableros

const lineas = (...l: [string, number, number][]) => JSON.stringify(l.map(([nombre, cantidad, precio]) => ({ id: nombre, nombre, cantidad, precio, subtotal: cantidad * precio })));
/** Carga un pedido ya en la etapa y con las fechas que hagan falta. */
async function pedido(d: Record<string, unknown>) {
  const contacto = d.contacto_id ?? (await guardarContacto(db, { nombre: "Ana", telefono: "549111" }, "manual")).id;
  const todo = { categoria: "pedido", responsable: "luca", resumen: "Algo", origen: "manual", estado: "nueva", ...d, contacto_id: contacto };
  const campos = Object.keys(todo);
  return (await db.query<{ id: string }>(`insert into consultas (${campos}) values (${campos.map((_, i) => `$${i + 1}`)}) returning id::text`, Object.values(todo))).rows[0]!.id;
}
const ids = (c?: Cifra) => c!.lista.map((x) => x.pedido.id).sort((a, b) => Number(a) - Number(b));

test("ventas: vendido, envío aparte, ticket, comparación, sin total y diferencias", async () => {
  const v = (total: number | null, confirmado_en: string, extra = {}) => pedido({ estado: "confirmada", total, confirmado_en, creado: "2026-06-01T12:00:00Z", ...extra });
  const a = await v(1000, "2026-12-10T15:00:00Z", { costo_envio: 300, detalle: lineas(["Pack", 2, 400]) }); // los productos suman 800
  const b = await v(3000, "2026-12-11T02:30:00Z", { estado: "entregada", detalle: lineas(["Pack", 3, 1000]) }); // en Buenos Aires todavía es 10
  const c = await v(null, "2026-12-12T15:00:00Z");
  const antes = await v(2000, "2026-12-08T15:00:00Z");
  await v(9000, "2026-12-13T03:00:00Z"); // ya es 13
  await v(9000, "2026-12-11T15:00:00Z", { estado: "perdida" });
  const r = await ventasDe("periodo=otro&desde=2026-12-10&hasta=2026-12-12");
  expect(r.actual).toMatchObject({ vendido: { valor: 4000 }, pedidos: { valor: 3 }, ticket: { valor: 2000 }, envio: { valor: 300 } });
  expect(r.anterior).toEqual({ desde: "2026-12-07", hasta: "2026-12-09" });
  expect(r.antes.vendido.valor).toBe(2000);
  expect(ids(r.antes.vendido)).toEqual([antes]);
  expect(ids(r.actual.vendido)).toEqual([a, b, c]);
  expect(ids(r.sinTotal)).toEqual([c]);
  expect(r.diferencias).toMatchObject({ valor: 200 });
  expect(ids(r.diferencias)).toEqual([a]);
  expect(r.evolucion.map((x) => x.valor)).toEqual([4000, 0, 0]);
  expect(r.productos.cifras).toMatchObject([{ nombre: "Pack", unidades: 5, valor: 3800 }]);
  expect((await db.query<{ total: number }>("select total from consultas where id = $1", [a])).rows[0]!.total).toBe(1000); // no se corrige solo
});

test("ventas: los desgloses y la evolución siempre suman lo vendido, y los filtros valen para todo", async () => {
  const beto = (await guardarContacto(db, { nombre: "Beto", telefono: "549112", tipo: "empresa" }, "manual")).id;
  for (let i = 0; i < 24; i++) {
    await pedido({ estado: i % 3 ? "confirmada" : "entregada", total: 100 + i, confirmado_en: `2026-${String(1 + (i % 12)).padStart(2, "0")}-15T12:00:00Z`,
      categoria: i % 2 ? "viandas" : "pedido", origen: i % 5 ? "whatsapp" : "formulario", responsable: i % 4 ? "luca" : "nico", ...(i % 2 && { contacto_id: beto }) });
  }
  for (const dias of ["2026-12-01&hasta=2026-12-31", "2026-08-01&hasta=2026-12-31", "2026-01-01&hasta=2026-12-31"]) {
    const r = await ventasDe(`periodo=otro&desde=${dias}`);
    const suma = (l: Cifra[]) => l.reduce((s, c) => s + c.valor!, 0);
    expect(suma(r.evolucion)).toBe(r.actual.vendido.valor);
    for (const g of r.grupos) expect(suma(g.cifras)).toBe(r.actual.vendido.valor);
    for (const c of r.cifras.values()) if (!c.promedio) expect(c.lista.reduce((s, x) => s + x.aporte, 0)).toBe(c.valor);
  }
  const f = await ventasDe("periodo=anio&categoria=viandas&tipo=empresa&origen=whatsapp", "2026-12-31");
  expect(f.actual.pedidos.valor).toBeGreaterThan(0);
  expect(f.actual.pedidos.lista.every(({ pedido: p }) => p.categoria === "viandas" && p.tipo === "empresa" && p.origen === "whatsapp")).toBe(true);
  expect((await ventasDe("periodo=anio&tipo=sin_definir", "2026-12-31")).actual.pedidos.valor).toBe(12);
});

test("ventas: embudo, conversión y tiempo por etapa, sin contar lo que se deshizo", async () => {
  const id = await pedido({ total: 500, estado: "presupuestada" });
  await cambiarEstado(db, id, "esperando_pago", "Luca");
  await deshacerMovimiento(db, (await cambiarEstado(db, id, "perdida", "Luca"))!, "Luca"); // no pasó
  await cambiarEstado(db, id, "confirmada", "Luca");
  const perdido = await pedido({ estado: "presupuestada" });
  await cambiarEstado(db, perdido, "esperando_pago", "Luca");
  await cambiarEstado(db, perdido, "perdida", "Luca");
  // La IA lo pasa sola: queda en el historial y no en actividad.
  const beto = (await guardarContacto(db, { nombre: "Beto", telefono: "549112" }, "manual")).id;
  const solo = await pedido({ contacto_id: beto, origen: "whatsapp" });
  expect(await crearConsulta(db, { contacto: beto, categoria: "comprobante_o_pago", responsable: "luca", resumen: "Pagó", origen: "whatsapp" })).toBe(solo);
  await pedido({ categoria: "reclamo" });
  await pedido({ categoria: "alergia_o_celiaquia" });
  await pedido({ categoria: "comprobante_o_pago" });

  const r = await ventasDe();
  expect(ids(r.conversion.entraron)).toEqual([id, perdido, solo]);
  expect(ids(r.conversion.confirmados)).toEqual([id]);
  expect(r.embudo.map((e) => e.llegaron.valor)).toEqual([3, 3, 3, 1, 0]);
  expect(ids(r.cifras.get("tiempo:esperando_pago"))).toEqual([id, perdido]);
  expect(ids(r.cifras.get("tiempo:nueva"))).toEqual([solo]);
  expect(r.cifras.get("tiempo:confirmada")!.valor).toBeNull();
});

test("tiempo por etapa: suma las vueltas y no inventa los tramos que faltan", () => {
  const el = (d: number) => new Date(Date.UTC(2026, 0, d));
  expect(estadias(el(1), [
    { de: "nueva", a: "presupuestada", cuando: el(3) }, { de: "presupuestada", a: "nueva", cuando: el(4) }, { de: "nueva", a: "perdida", cuando: el(5) },
  ])).toEqual({ nueva: 3, presupuestada: 1 });
  expect(estadias(el(1), [{ de: "nueva", a: "presupuestada", cuando: el(2) }, { de: "esperando_pago", a: "confirmada", cuando: el(9) }])).toEqual({ nueva: 1 });
  expect(estadias(el(1), [])).toEqual({});
});

test("operación: entregas, cantidades a preparar y alertas", async () => {
  const hoy = "2026-12-28";
  const p = (fecha_evento: string | null, estado: string, extra = {}) => pedido({ fecha_evento, estado, entrega: "retiro", horario: "10:00 hs", detalle: lineas(["Pack", 2, 100]), ...extra });
  const tarde = await p(hoy, "confirmada", { horario: "16 a 19 hs", detalle: lineas(["Pack", 3, 100], ["Torta", 1, 50]) });
  const temprano = await p(hoy, "confirmada", { horario: "9 hs", entrega: "envio", direccion: "Calle 1" });
  const entregado = await p(hoy, "entregada", { horario: "a confirmar" });
  const manana = await p("2026-12-29", "confirmada", { detalle: null });
  const septimo = await p("2027-01-03", "confirmada", { entrega: "envio" }); // sin dirección
  await p("2027-01-04", "confirmada");
  const vencido = await p("2026-12-27", "confirmada");
  const vencidoAbierto = await p("2026-12-20", "presupuestada");
  await p("2026-12-20", "entregada");
  await p("2026-12-20", "perdida");
  const pronto = await p("2026-12-31", "esperando_pago");
  await p("2027-01-01", "nueva");
  const sinFecha = await p(null, "confirmada", { horario: null });

  const o = await leerOperacion(db, new URLSearchParams("dias=hoy"), hoy);
  expect(o.entregas.map((e) => e.total.valor)).toEqual([3, 1, 5]);
  expect(o.cifras.get("entregas:hoy:retiro")!.lista.map((x) => x.pedido.id)).toEqual([tarde, entregado]); // por hora, y al final lo que no se entiende
  expect(ids(o.cifras.get("entregas:hoy:envio"))).toEqual([temprano]);
  expect(o.preparar.map((c) => [c.nombre, c.valor])).toEqual([["Pack", 5], ["Torta", 1]]); // sin lo ya entregado
  expect(o.alertas.map(ids)).toEqual([[vencido, vencidoAbierto], [pronto], [septimo, sinFecha]]);
  expect(o.alertas[2]!.lista.map((x) => x.nota).sort()).toEqual(["Falta: dirección", "Falta: fecha, horario"]);

  const semana = await leerOperacion(db, new URLSearchParams(), hoy);
  expect(ids(semana.cifras.get("entregas:semana"))).toEqual([tarde, temprano, entregado, manana, septimo]);
  expect(ids(semana.sinProductos)).toEqual([manana]);
  expect(semana.agenda.map((d) => d.dia)).toEqual([hoy, "2026-12-29", "2027-01-03"]);
});

test("horarios escritos de todas las formas", () => {
  for (const [t, h] of [["10:00 hs", 600], ["16 a 19 hs", 960], ["9.30", 570], ["a las 5 de la tarde", 1020], ["8 pm", 1200], ["12 hs", 720]] as const) expect(horaDe(t)).toBe(h);
  for (const t of [null, "", "a confirmar", "a la mañana", "50 personas", "24/12"]) expect(horaDe(t)).toBeUndefined();
});

test("períodos: se leen de la dirección y se comparan con los mismos días anteriores", () => {
  const p = (q: string) => leerPeriodo(new URLSearchParams(q), "2026-12-28");
  expect(p("")).toEqual({ clave: "mes", desde: "2026-12-01", hasta: "2026-12-28" });
  expect(p("periodo=semana")).toMatchObject({ desde: "2026-12-22", hasta: "2026-12-28" });
  expect(p("periodo=pasado")).toMatchObject({ desde: "2026-11-01", hasta: "2026-11-30" });
  expect(p("periodo=doce")).toMatchObject({ desde: "2025-12-29" });
  expect(p("periodo=otro&desde=2026-12-20&hasta=2026-12-10")).toMatchObject({ desde: "2026-12-10", hasta: "2026-12-20" });
  expect(p("periodo=otro&desde=2026-02-31&hasta=x")).toMatchObject({ desde: "2026-12-01", hasta: "2026-12-28" });
  expect(p("periodo=toString")).toMatchObject({ clave: "mes" });
  expect(periodoAnterior(p(""))).toEqual({ desde: "2026-11-03", hasta: "2026-11-30" });
  expect(diferencia({ total: null, detalle: [] } as never)).toBe(0);
});

/** Todo lo que hay en la base, para ver que una prueba no deja nada. */
const foto = async () => Object.fromEntries(await Promise.all(["contactos", "mensajes", "consultas", "presupuestos", "actividad", "cambios", "productos"].map(async (t) => [t, await filas(t)])));
async function probando(texto: string, previo?: EstadoPrueba, env: Record<string, string> = telefonos) {
  const conexion = await pool?.connect();
  try {
    // El estado va y vuelve de la pantalla como JSON.
    return JSON.parse(JSON.stringify(await probar((conexion ?? db) as Base, claude, negocioDePrueba(env).negocio, texto, previo))) as Awaited<ReturnType<typeof probar>>;
  } finally { conexion?.release(); }
}

test("chat de prueba: sigue la charla con las reglas de WhatsApp y no guarda ni manda nada", async () => {
  await guardarContacto(db, { nombre: "Ana", telefono: "549111" }, "manual");
  const antes = await foto();
  guion = [usar("ver_catalogo", {}), usar("calcular_presupuesto", { items: [{ id: "promo-2", cantidad: 1 }], medio_pago: "transferencia" }), usar("guardar_datos", { nombre: "Eva", email: "eva@x.com" }), texto("Son *$230.000* por transferencia, estimado.")];
  const uno = await probando("¡Hola! Vengo de Instagram. Quiero el pack de pernil");
  expect(uno.estado).toMatchObject({ contactos: [{ nombre: "Eva", email: "eva@x.com", fuente: "Instagram" }], mensajes: [{ rol: "cliente" }, { rol: "ia" }], presupuestos: [{ total: 230000 }], consultas: [] });
  guion = [usar("derivar", { categoria: "pedido", resumen: "Pack de pernil", fecha_evento: "2027-01-20", entrega: "retiro" }), texto("¡Listo! Te paso con el equipo.")];
  const previos = pedidosAClaude.length;
  const dos = await probando("Dale, lo quiero", uno.estado);
  expect(pedidosAClaude[previos].messages.map((m: any) => m.role)).toEqual(["user", "assistant", "user"]);
  expect(pedidosAClaude[previos].system[1].text).toContain("nombre, mail");
  expect(dos.estado.consultas).toMatchObject([{ categoria: "pedido", responsable: "luca", total: 230000, estado: "presupuestada", fecha_evento: "2027-01-20" }]);
  expect(dos.estado.mensajes.at(-1)!.texto).toContain("wa.me/5491100000002");
  const llamadas = pedidosAClaude.length;
  const tres = await probando("¿Hola?", dos.estado);
  expect(tres.estado.mensajes.at(-1)!.texto).toContain("ya la tiene Luca"); // en pausa, como en WhatsApp
  expect(pedidosAClaude).toHaveLength(llamadas);
  expect(enviados).toEqual([]);
  expect(await foto()).toEqual(antes);
});

test("chat de prueba: muestra lo que frenó un control y por qué no contesta Claude", async () => {
  const antes = await foto();
  guion = [texto("Te lo dejo en $99.000")];
  const r = await probando("precio?");
  expect(r.frenada).toBe("Te lo dejo en $99.000");
  expect(r.estado.mensajes.at(-1)!.texto).not.toContain("99.000");
  await expect(probando("hola")).rejects.toBeInstanceOf(FalloPrueba);
  const alergia = await probando("Tienen algo sin TACC?", undefined, {});
  expect(alergia.estado.consultas).toMatchObject([{ categoria: "alergia_o_celiaquia" }]);
  // Un estado armado a mano no puede tocar a un cliente de verdad.
  const ana = (await guardarContacto(db, { nombre: "Ana", telefono: "549111" }, "manual")).id;
  const contacto = { ...r.estado.contactos[0], id: Number(ana) };
  await expect(probando("hola", { ...r.estado, contactos: [contacto] })).rejects.toThrow();
  expect((await filas("contactos")).map((c) => c.nombre)).toEqual(["Ana"]);
  expect((await foto()).mensajes).toEqual(antes.mensajes);
  expect([negocioDePrueba({}).deEjemplo, negocioDePrueba(telefonos).deEjemplo]).toEqual([true, false]);
});
