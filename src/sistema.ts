// Las propiedades que vienen con la app: las columnas de cada tabla. Un administrador puede cambiar cómo se ven; el nombre interno y el tipo, no.
// Sin base ni zod: también lo usa el navegador.
import type { Objeto } from "./cambios";
import { ETIQUETAS, NOMBRES } from "./derivacion";
import { ESTADOS } from "./estados";
import { FUENTES } from "./fuentes";

type Definicion = {
  nombre: string; tipo: string; etiqueta: string;
  /** Sin grupo, tiene un lugar fijo en la ficha o la carga la app: solo se le cambia la etiqueta. */
  grupo?: string;
  /** Obligatoria siempre: sin esto la app no puede guardar. */
  siempre?: true;
  /** Un administrador puede volverla obligatoria en la carga a mano. */
  exigible?: true;
  /** Se pide y se exige solo si otro dato tiene ese valor. */
  soloSi?: [campo: string, valor: string];
  opciones?: Record<string, string>;
  /** Las opciones se pueden renombrar. Las etapas y los responsables no: hay reglas y mensajes de la IA que dependen de ellos. */
  renombrables?: true;
  /** No son opciones cerradas: se puede escribir otra cosa. */
  sugerencias?: readonly string[];
  ancha?: true; max?: number;
};
const TIPO = { particular: "Particular", empresa: "Empresa" };

export const DEL_SISTEMA: Record<Objeto, Definicion[]> = {
  cliente: [
    { nombre: "nombre", tipo: "Texto", etiqueta: "Nombre", grupo: "Datos", siempre: true, max: 120 },
    { nombre: "apellido", tipo: "Texto", etiqueta: "Apellido", grupo: "Datos", exigible: true, max: 120 },
    { nombre: "telefono", tipo: "Teléfono", etiqueta: "Celular", grupo: "Datos", siempre: true, max: 40 },
    { nombre: "email", tipo: "Mail", etiqueta: "Mail", grupo: "Datos", exigible: true, max: 200 },
    { nombre: "dni", tipo: "Texto", etiqueta: "DNI", grupo: "Datos", exigible: true, max: 20 },
    { nombre: "fuente", tipo: "Texto", etiqueta: "Origen del contacto", grupo: "Datos", exigible: true, sugerencias: FUENTES, max: 80 },
    { nombre: "tipo", tipo: "Selección única", etiqueta: "Particular o empresa", grupo: "Datos", exigible: true, opciones: TIPO, renombrables: true },
    { nombre: "empresa", tipo: "Texto", etiqueta: "Empresa", grupo: "Datos", exigible: true, soloSi: ["tipo", "empresa"], max: 120 },
    { nombre: "cuit", tipo: "Texto", etiqueta: "CUIT/CUIL de la empresa", grupo: "Datos", exigible: true, soloSi: ["tipo", "empresa"], max: 20 },
    { nombre: "notas", tipo: "Texto largo", etiqueta: "Notas", grupo: "Datos", exigible: true, max: 4000 },
    { nombre: "nombre_whatsapp", tipo: "Automática", etiqueta: "Nombre en WhatsApp" },
    { nombre: "origen", tipo: "Automática", etiqueta: "Por dónde entró" },
    { nombre: "id_externo", tipo: "Automática", etiqueta: "Id en la app anterior" },
  ],
  pedido: [
    { nombre: "resumen", tipo: "Texto largo", etiqueta: "Qué necesita", grupo: "Detalle", exigible: true, max: 4000 },
    { nombre: "total", tipo: "Moneda", etiqueta: "Total sin envío", grupo: "Detalle", exigible: true },
    { nombre: "costo_envio", tipo: "Moneda", etiqueta: "Costo de envío", grupo: "Detalle", exigible: true, soloSi: ["entrega", "envio"] },
    { nombre: "tipo", tipo: "Selección única", etiqueta: "Particular o empresa", grupo: "Detalle", exigible: true, opciones: TIPO, renombrables: true },
    { nombre: "categoria", tipo: "Selección única", etiqueta: "Tipo de pedido", grupo: "Detalle", siempre: true, opciones: ETIQUETAS, renombrables: true },
    { nombre: "fecha_evento", tipo: "Fecha", etiqueta: "Fecha", grupo: "Detalle", exigible: true },
    { nombre: "personas", tipo: "Número", etiqueta: "Personas", grupo: "Detalle", exigible: true },
    { nombre: "entrega", tipo: "Selección única", etiqueta: "Entrega", grupo: "Detalle", exigible: true, opciones: { retiro: "Retiro en San Telmo", envio: "Envío a domicilio" }, renombrables: true },
    { nombre: "horario", tipo: "Texto", etiqueta: "Horario", grupo: "Detalle", exigible: true, max: 60 },
    { nombre: "responsable", tipo: "Selección única", etiqueta: "Responsable", grupo: "Detalle", opciones: NOMBRES },
    { nombre: "direccion", tipo: "Texto", etiqueta: "Dirección de envío", grupo: "Detalle", exigible: true, soloSi: ["entrega", "envio"], ancha: true, max: 300 },
    { nombre: "contacto_id", tipo: "Cliente", etiqueta: "Cliente", siempre: true },
    { nombre: "estado", tipo: "Etapa", etiqueta: "Etapa", opciones: ESTADOS },
    { nombre: "detalle", tipo: "Productos", etiqueta: "Productos" },
    { nombre: "medio_pago", tipo: "Selección única", etiqueta: "Medio de pago", opciones: { transferencia: "Transferencia", efectivo: "Efectivo" } },
    { nombre: "origen", tipo: "Automática", etiqueta: "Por dónde entró" },
    { nombre: "confirmado_por", tipo: "Automática", etiqueta: "Confirmado por" },
    { nombre: "confirmado_en", tipo: "Automática", etiqueta: "Confirmado el" },
  ],
  producto: [
    { nombre: "transferencia", tipo: "Moneda", etiqueta: "Precio por transferencia", grupo: "Precios", exigible: true },
    { nombre: "efectivo", tipo: "Moneda", etiqueta: "Precio en efectivo", grupo: "Precios", exigible: true },
    { nombre: "nombre", tipo: "Texto", etiqueta: "Nombre", grupo: "Datos", siempre: true, ancha: true, max: 200 },
    { nombre: "incluye", tipo: "Texto largo", etiqueta: "Qué incluye o de qué se trata", grupo: "Datos", exigible: true, max: 2000 },
    { nombre: "rubro", tipo: "Selección única", etiqueta: "Rubro", grupo: "Datos", siempre: true },
    { nombre: "activo", tipo: "Sí o no", etiqueta: "Estado", grupo: "Datos", opciones: { si: "Se ofrece", no: "No se ofrece" } },
    { nombre: "personas", tipo: "Número", etiqueta: "Para cuántas personas", grupo: "Datos", exigible: true },
    { nombre: "hasta", tipo: "Fecha", etiqueta: "Vigente hasta", grupo: "Datos", exigible: true },
    { nombre: "lote", tipo: "Número", etiqueta: "Se vende de a", grupo: "Datos", exigible: true },
    { nombre: "unidad", tipo: "Texto", etiqueta: "Unidad", grupo: "Datos", exigible: true, max: 100 },
  ],
};

/** Lo que cambió un administrador. Vacío es "como viene con la app". */
export type Ajuste = {
  objeto: Objeto; nombre: string; etiqueta: string | null; grupo: string | null; orden: number | null; obligatoria: boolean;
  /** Etiquetas nuevas por valor, o la lista de sugerencias. */
  opciones: Record<string, string> | string[] | null;
};
export type DelSistema = Definicion & {
  id: string; objeto: Objeto; orden: number; obligatoria: boolean;
  /** Solo lo que un administrador cambió, para no pisar los textos cortos de tarjetas y filtros. */
  cambiada?: string; distintas: Record<string, string>;
};

export const ID_SISTEMA = "sistema.";
const PRIMERAS = -1000; // sin reordenar, van antes que las que crea el equipo

export const sistemaDe = (objeto: Objeto, ajustes: Ajuste[] = []): DelSistema[] => DEL_SISTEMA[objeto].map((d, i) => {
  const a = ajustes.find((x) => x.objeto === objeto && x.nombre === d.nombre);
  const distintas = d.renombrables && a?.opciones && !Array.isArray(a.opciones) ? a.opciones : {};
  return {
    ...d, id: ID_SISTEMA + d.nombre, objeto, orden: a?.orden ?? PRIMERAS + i,
    etiqueta: a?.etiqueta ?? d.etiqueta, cambiada: a?.etiqueta ?? undefined,
    grupo: d.grupo && (a?.grupo ?? d.grupo), obligatoria: Boolean(d.siempre || (d.exigible && a?.obligatoria)),
    distintas, opciones: d.opciones && { ...d.opciones, ...distintas },
    sugerencias: d.sugerencias && (Array.isArray(a?.opciones) ? a.opciones : d.sugerencias),
  };
});

/** Los textos de las propiedades de un objeto. `corta` y `cortas` son los que usa una pantalla si nadie los cambió. */
export function textosDe(lista: DelSistema[]) {
  const de = (nombre: string) => lista.find((p) => p.nombre === nombre);
  return {
    etiqueta: (nombre: string, corta?: string): string => { const p = de(nombre); return p?.cambiada ?? corta ?? p?.etiqueta ?? nombre; },
    opciones: (nombre: string, cortas?: Record<string, string>): Record<string, string> => { const p = de(nombre); return cortas ? { ...cortas, ...p?.distintas } : p?.opciones ?? {}; },
    obligatoria: (nombre: string): boolean => de(nombre)?.obligatoria ?? false,
  };
}
export type Textos = ReturnType<typeof textosDe>;

type Datos = Record<string, unknown>;
const vacio = (v: unknown) => v === null || v === undefined || v === "";
/** Si en este caso hay que exigirla: el CUIT, por ejemplo, solo a una empresa. */
export const seExige = (p: Pick<DelSistema, "obligatoria" | "soloSi">, datos: Datos): boolean => p.obligatoria && (!p.soloSi || datos[p.soloSi[0]] === p.soloSi[1]);
/** La primera obligatoria que falta en una carga a mano. */
export const faltaCargar = (lista: DelSistema[], datos: Datos): DelSistema | undefined =>
  lista.find((p) => p.exigible && seExige(p, datos) && vacio(datos[p.nombre]));
/** Si no se puede dejar vacía al editar. Las que dependen de otro dato sí se pueden vaciar, porque ese dato pudo cambiar. */
export const noSeVacia = (lista: DelSistema[], nombre: string, valor: unknown): DelSistema | undefined =>
  vacio(valor) ? lista.find((p) => p.nombre === nombre && p.exigible && p.obligatoria && !p.soloSi) : undefined;
