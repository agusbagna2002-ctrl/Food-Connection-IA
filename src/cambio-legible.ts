// Cómo se lee un cambio en la ficha.
import type { Cambio } from "./cambios";
import { loteDe, type Linea } from "./cotizador";
import { ETIQUETAS, NOMBRES } from "./derivacion";
import { cuitLegible, dniLegible } from "./documentos";
import { ESTADOS } from "./estados";
import { valorLegible, type Propiedad } from "./propiedades";
import { telefonoLegible } from "./telefono";

const zona = "America/Argentina/Buenos_Aires";
const pesos = (v: unknown) => `$${Number(v).toLocaleString("es-AR")}`;
const numero = (v: unknown) => Number(v).toLocaleString("es-AR");
const fecha = (v: unknown) => String(v).split("-").reverse().join("/");
const momento = (v: unknown) =>
  new Date(String(v)).toLocaleString("es-AR", { timeZone: zona, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const de = (nombres: Record<string, string>) => (v: unknown) => nombres[String(v)] ?? String(v);

const CAMPOS: Record<string, [etiqueta: string, leer?: (v: unknown) => string]> = {
  // pedidos
  contacto_id: ["Cliente"], categoria: ["Tipo de pedido", de(ETIQUETAS)], responsable: ["Responsable", de(NOMBRES)], resumen: ["Qué necesita"],
  fecha_evento: ["Fecha", fecha], personas: ["Personas", numero], medio_pago: ["Medio de pago", de({ efectivo: "Efectivo", transferencia: "Transferencia" })],
  total: ["Total sin envío", pesos], costo_envio: ["Costo de envío", pesos], entrega: ["Entrega", de({ retiro: "Retiro en San Telmo", envio: "Envío a domicilio" })],
  horario: ["Horario"], direccion: ["Dirección de envío"], estado: ["Etapa", de(ESTADOS)], confirmado_por: ["Confirmado por"], confirmado_en: ["Confirmado el", momento],
  // clientes
  nombre: ["Nombre"], apellido: ["Apellido"], nombre_whatsapp: ["Nombre en WhatsApp"], telefono: ["Celular", (v) => telefonoLegible(String(v))], email: ["Mail"],
  dni: ["DNI", (v) => dniLegible(String(v)) ?? String(v)], cuit: ["CUIT/CUIL", (v) => cuitLegible(String(v)) ?? String(v)], empresa: ["Empresa"], fuente: ["Origen del contacto"], notas: ["Notas"],
  tipo: ["Particular o empresa", de({ particular: "Particular", empresa: "Empresa" })], id_externo: ["Id en la app anterior"],
  // productos
  rubro: ["Rubro"], incluye: ["Qué incluye"], unidad: ["Unidad"], lote: ["Se vende de a", numero], efectivo: ["Precio en efectivo", pesos], transferencia: ["Precio por transferencia", pesos],
  hasta: ["Vigente hasta", fecha], activo: ["Estado", (v) => (v ? "Se ofrece" : "No se ofrece")],
};

export const etiquetaDe = (campo: string) => (campo === "detalle" ? "Productos" : campo === "origen" ? "Por dónde entró" : CAMPOS[campo]?.[0] ?? campo);

/** Qué se sumó, qué se quitó y qué cambió entre dos listas de productos. */
export function difProductos(antes: Linea[], despues: Linea[]): string[] {
  const precio = (l: Linea) => pesos(l.precio) + (loteDe(l) > 1 ? ` cada ${loteDe(l)}` : "");
  const lineas = despues.flatMap((d) => {
    const a = antes.find((x) => x.id === d.id);
    if (!a) return [`Se sumó ${numero(d.cantidad)} x ${d.nombre}`];
    const cambios: string[] = [];
    if (a.nombre !== d.nombre) cambios.push(`${a.nombre} pasó a llamarse ${d.nombre}`);
    if (a.cantidad !== d.cantidad) cambios.push(`${d.nombre}: de ${numero(a.cantidad)} a ${numero(d.cantidad)}`);
    if (precio(a) !== precio(d)) cambios.push(`${d.nombre}: precio de ${precio(a)} a ${precio(d)}`);
    return cambios;
  });
  const quitados = antes.filter((a) => !despues.some((d) => d.id === a.id));
  return [...lineas, ...quitados.map((a) => `Se quitó ${numero(a.cantidad)} x ${a.nombre}`)];
}

export type CambioLegible = { etiqueta: string; anterior?: string; nuevo?: string; lineas?: string[] };
export function leerCambio(c: Pick<Cambio, "campo" | "anterior" | "nuevo">, propiedades: Propiedad[] = []): CambioLegible {
  const propia = propiedades.find((p) => c.campo === `propiedades.${p.nombre}`);
  if (propia) return { etiqueta: propia.etiqueta, anterior: valorLegible(propia, c.anterior) || undefined, nuevo: valorLegible(propia, c.nuevo) || undefined };
  if (c.campo === "detalle") return { etiqueta: "Productos", lineas: difProductos((c.anterior ?? []) as Linea[], (c.nuevo ?? []) as Linea[]) };
  const [etiqueta, leer = String] = CAMPOS[c.campo] ?? [c.campo];
  const valor = (v: unknown) => (v === null || v === "" ? undefined : leer(v));
  return { etiqueta, anterior: valor(c.anterior), nuevo: valor(c.nuevo) };
}
