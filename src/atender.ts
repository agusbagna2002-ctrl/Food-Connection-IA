import type Anthropic from "@anthropic-ai/sdk";
import * as base from "./base";
import type { Negocio } from "./config";
import { mencionaAlergia, montosInventados, pareceConfirmarPago } from "./controles";
import { type Categoria, CATEGORIAS, destino, enlace, ETIQUETAS, NOMBRES } from "./derivacion";
import { responder, type Turno } from "./ia";
import type { WhatsApp } from "./whatsapp";

/** Lo que el cliente no ve: Claude falló o un control frenó la respuesta. */
export type Suceso = { tipo: "fallo"; error: unknown } | { tipo: "freno"; texto: string };
export type Servicios = { db: base.Base; claude: Anthropic; whatsapp: WhatsApp; negocio: Negocio; /** Para el chat de prueba. */ anotar?(s: Suceso): void };

const PAUSA_HORAS = 12;
const TOPE_DIARIO = 40; // respuestas de la IA por contacto: cuida el gasto

/** Contesta lo pendiente de un contacto. Si llegan varios mensajes juntos, los contesta de una. */
export async function atender(s: Servicios, contactoId: string, espera = 4000): Promise<void> {
  // Sirve para juntar "hola" + "precio?" + "para 20" en una sola respuesta.
  await new Promise((r) => setTimeout(r, espera));
  // Vuelve a mirar después de soltar el turno, por si entró algo en el medio.
  while ((await base.pendientes(s.db, contactoId)).length) {
    if (!(await base.tomarTurno(s.db, contactoId))) return;
    try {
      const nuevos = await base.pendientes(s.db, contactoId);
      if (nuevos.length) {
        // Se marcan antes de contestar: ante un corte es mejor no responder dos veces.
        await base.marcarAtendidos(s.db, nuevos.map((m) => m.id));
        await contestar(s, contactoId, nuevos.map((m) => m.texto).join("\n"));
      }
    } finally {
      await base.soltarTurno(s.db, contactoId);
    }
  }
}

async function contestar(s: Servicios, contactoId: string, texto: string): Promise<void> {
  const contacto = await base.verContacto(s.db, contactoId);

  if (contacto.pausado) {
    const categoria = CATEGORIAS.find((c) => c === contacto.derivado_a) ?? "otro";
    const { quien, telefono } = destino(categoria, s.negocio);
    return mandar(s, contacto, `Tu consulta ya la tiene ${NOMBRES[quien]}. Para seguir, escribile por acá 👇\n${enlace(categoria, telefono)}`);
  }
  if (mencionaAlergia(texto)) {
    return derivar(s, contacto, "alergia_o_celiaquia", texto,
      "Por seguridad, las consultas sobre alergias y celiaquía las responde siempre una persona del equipo.");
  }
  if ((await base.respuestasDelDia(s.db, contactoId)) >= TOPE_DIARIO) {
    return derivar(s, contacto, "otro", texto, "Para seguir mejor con tu consulta, te paso con una persona del equipo.");
  }

  let turno;
  try {
    turno = await responder(s.claude, s.db, s.negocio, await base.historial(s.db, contactoId), contacto.cargados);
  } catch (error) {
    console.error("Falló la IA", { contactoId, error });
    s.anotar?.({ tipo: "fallo", error });
    return derivar(s, contacto, "otro", texto, "Perdón, tuve un problema para responderte. Te paso con una persona del equipo.");
  }

  const inventados = montosInventados(turno.texto, turno.montosPermitidos);
  if (inventados.length || pareceConfirmarPago(turno.texto)) {
    console.error("Respuesta frenada", { contactoId, inventados });
    s.anotar?.({ tipo: "freno", texto: turno.texto });
    return derivar(s, contacto, turno.derivar?.categoria ?? (inventados.length ? "pedido" : "comprobante_o_pago"),
      turno.derivar?.resumen ?? texto, "Eso prefiero que te lo confirme una persona del equipo.");
  }

  if (Object.keys(turno.datos).length) await base.completarDatos(s.db, contactoId, turno.datos);
  if (turno.presupuesto) {
    const { medio, lineas, total } = turno.presupuesto;
    await base.guardarPresupuesto(s.db, contactoId, medio, lineas, total);
  }
  if (turno.derivar) return derivar(s, contacto, turno.derivar.categoria, turno.derivar.resumen, turno.texto, turno.derivar);
  return mandar(s, contacto, turno.texto);
}

async function derivar(
  s: Servicios, contacto: base.Contacto, categoria: Categoria, resumen: string, mensaje: string,
  evento: Omit<NonNullable<Turno["derivar"]>, "categoria" | "resumen"> = {},
): Promise<void> {
  const { quien, telefono } = destino(categoria, s.negocio);
  await base.pausarIA(s.db, contacto.id, PAUSA_HORAS, categoria);
  const consulta = await base.crearConsulta(s.db, {
    contacto: contacto.id, categoria, tipo: categoria === "evento_empresarial" ? "empresa" : null, responsable: quien, resumen: resumen.slice(0, 1000), origen: "whatsapp",
    fecha_evento: evento.fecha_evento, personas: evento.personas,
    entrega: evento.entrega, horario: evento.horario, direccion: evento.direccion, pedido: await base.ultimoPresupuesto(s.db, contacto.id),
  });
  // El cliente recibe el enlace aunque falle el aviso interno.
  await mandar(s, contacto, `${mensaje}\n\nSeguí con ${NOMBRES[quien]} por acá 👇\n${enlace(categoria, telefono)}`.trim());
  await avisarEquipo(s, consulta, categoria, contacto, resumen);
}

export async function avisarEquipo(
  s: Pick<Servicios, "db" | "whatsapp" | "negocio">, consulta: string, categoria: Categoria,
  contacto: { nombre: string | null; telefono: string | null }, resumen: string,
): Promise<void> {
  try {
    const avisado = await s.whatsapp.avisar(destino(categoria, s.negocio).telefono, [
      ETIQUETAS[categoria], contacto.nombre ?? "Sin nombre", contacto.telefono ?? "Sin teléfono", resumen.slice(0, 500),
    ]);
    if (avisado) await base.marcarAvisada(s.db, consulta);
  } catch (error) {
    console.error("No salió el aviso interno", { consulta, error });
  }
}

async function mandar(s: Servicios, contacto: base.Contacto, texto: string): Promise<void> {
  const recortado = texto.slice(0, 4096); // límite de WhatsApp
  const waId = await s.whatsapp.enviarTexto(contacto, recortado);
  await base.guardarRespuesta(s.db, contacto.id, recortado, waId);
}
