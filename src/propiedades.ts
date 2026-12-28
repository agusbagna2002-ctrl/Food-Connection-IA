// Propiedades de clientes, pedidos y productos: las del sistema y las que crea el equipo. Sin base ni zod: también lo usa el navegador.
import type { Objeto } from "./cambios";
import { plano } from "./texto";

export const TIPOS_PROPIEDAD = {
  texto: "Texto", largo: "Texto largo", numero: "Número", moneda: "Moneda", fecha: "Fecha", si_no: "Sí o no", seleccion: "Selección única", multiple: "Selección múltiple",
} as const;
export type TipoPropiedad = keyof typeof TIPOS_PROPIEDAD;
export type OpcionPropiedad = { valor: string; etiqueta: string; archivada?: boolean };
export type Propiedad = {
  id: string; objeto: Objeto; nombre: string; etiqueta: string; tipo: TipoPropiedad; grupo: string;
  opciones: OpcionPropiedad[]; obligatoria: boolean; orden: number; archivada: boolean;
};
export type Valor = string | number | boolean | string[];
export type Valores = Record<string, Valor>;

export const NOMBRE_OBJETO: Record<Objeto, string> = { cliente: "Clientes", pedido: "Pedidos", producto: "Productos" };
export const conOpciones = (t: TipoPropiedad) => t === "seleccion" || t === "multiple";
export const nombreInterno = (etiqueta: string) => plano(etiqueta).replace(/[^a-z0-9]+/g, "_").replace(/^[_0-9]+|_+$/g, "").slice(0, 50).replace(/_+$/, "");

type DelSistema = [nombre: string, tipo: string, obligatoria?: true];
/** Las columnas de siempre. Se muestran, pero no se editan ni se archivan. */
export const DEL_SISTEMA: Record<Objeto, DelSistema[]> = {
  cliente: [
    ["nombre", "Texto", true], ["apellido", "Texto"], ["telefono", "Teléfono", true], ["email", "Mail"], ["dni", "Texto"], ["fuente", "Texto"], ["tipo", "Selección única"],
    ["empresa", "Texto"], ["cuit", "Texto"], ["notas", "Texto largo"], ["nombre_whatsapp", "Automática"], ["origen", "Automática"], ["id_externo", "Automática"],
  ],
  pedido: [
    ["contacto_id", "Cliente", true], ["categoria", "Selección única", true], ["estado", "Etapa"], ["responsable", "Selección única"], ["tipo", "Selección única"], ["resumen", "Texto largo"],
    ["detalle", "Productos"], ["medio_pago", "Selección única"], ["total", "Moneda"], ["costo_envio", "Moneda"], ["fecha_evento", "Fecha"], ["personas", "Número"], ["entrega", "Selección única"],
    ["horario", "Texto"], ["direccion", "Texto"], ["origen", "Automática"], ["confirmado_por", "Automática"], ["confirmado_en", "Automática"],
  ],
  producto: [
    ["nombre", "Texto", true], ["rubro", "Selección única", true], ["incluye", "Texto largo"], ["transferencia", "Moneda"], ["efectivo", "Moneda"], ["personas", "Número"],
    ["hasta", "Fecha"], ["lote", "Número"], ["unidad", "Texto"], ["activo", "Sí o no"],
  ],
};
/** Nombres que no puede usar una propiedad nueva: las columnas de las tablas y las de las descargas. */
export const reservado = (objeto: Objeto, nombre: string): boolean =>
  DEL_SISTEMA[objeto].some(([n]) => n === nombre) || ["id", "creado", "actualizado", "orden", "propiedades"].includes(nombre)
  || (objeto === "pedido" && ["contacto", "telefono"].includes(nombre));

const opcion = (p: Pick<Propiedad, "opciones">, v: unknown) => p.opciones.find((o) => o.valor === v)?.etiqueta ?? String(v);

/** Cómo se lee un valor. */
export function valorLegible(p: Pick<Propiedad, "tipo" | "opciones">, v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (Array.isArray(v)) return v.map((x) => opcion(p, x)).join(", ");
  switch (p.tipo) {
    case "seleccion": return opcion(p, v);
    case "si_no": return v ? "Sí" : "No";
    case "moneda": return `$${Number(v).toLocaleString("es-AR")}`;
    case "numero": return Number(v).toLocaleString("es-AR");
    case "fecha": return String(v).split("-").reverse().join("/");
    default: return String(v);
  }
}

/** El valor como lo escribe y lo manda un campo del panel. Los de una selección múltiple van separados por comas. */
export const comoTexto = (v: Valor | undefined): string | number | null =>
  v === undefined ? null : typeof v === "boolean" ? (v ? "si" : "no") : Array.isArray(v) ? v.join(",") : v;

/** Agrupadas como en la ficha: los grupos van en el orden de su primera propiedad. */
export function porGrupo<T extends Pick<Propiedad, "grupo">>(propiedades: T[]): [grupo: string, suyas: T[]][] {
  const grupos = new Map<string, T[]>();
  for (const p of propiedades) grupos.set(p.grupo, [...(grupos.get(p.grupo) ?? []), p]);
  return [...grupos];
}

// ---- Filtros ----

/** Un filtro es un texto: lo que tiene que contener, la opción elegida, "desde..hasta" o "-" para lo que falta completar. */
export const VACIO = "-";
export const conRango = (t: TipoPropiedad) => t === "numero" || t === "moneda" || t === "fecha";
export type Filtros = Record<string, string>;
export const leerRango = (filtro: string): [desde: string, hasta: string] => {
  const [desde = "", hasta = ""] = filtro.split("..");
  return [desde, hasta];
};
/** El límite de un rango listo para comparar, o undefined si está vacío o no se entiende. */
export function limite(tipo: TipoPropiedad, t: string): string | number | undefined {
  if (!t) return undefined;
  if (tipo === "fecha") return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : undefined;
  const n = Number(t.replace(/[$.\s]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
}

export function cumple(p: Propiedad, valor: Valor | undefined, filtro: string): boolean {
  if (!filtro) return true;
  if (!conRango(p.tipo) && filtro === VACIO) return valor === undefined;
  if (conRango(p.tipo)) {
    const [desde, hasta] = leerRango(filtro).map((t) => limite(p.tipo, t));
    if (desde === undefined && hasta === undefined) return true;
    return valor !== undefined && (desde === undefined || valor >= desde) && (hasta === undefined || valor <= hasta);
  }
  if (valor === undefined) return false;
  if (p.tipo === "si_no") return valor === (filtro === "si");
  if (Array.isArray(valor)) return valor.includes(filtro);
  return p.tipo === "seleccion" ? valor === filtro : plano(String(valor)).includes(plano(filtro));
}
export const cumpleTodo = (propiedades: Propiedad[], valores: Valores, filtros: Filtros) =>
  propiedades.every((p) => cumple(p, valores[p.nombre], filtros[p.nombre] ?? ""));
