// Cómo se lee un cambio en la ficha.
import type { Cambio } from "./cambios";
import { loteDe, type Linea } from "./cotizador";
import { cuitLegible, dniLegible } from "./documentos";
import { valorLegible, type Propiedad } from "./propiedades";
import { sistemaDe, type DelSistema } from "./sistema";
import { telefonoLegible } from "./telefono";

const zona = "America/Argentina/Buenos_Aires";
const pesos = (v: unknown) => `$${Number(v).toLocaleString("es-AR")}`;
const numero = (v: unknown) => Number(v).toLocaleString("es-AR");
const fecha = (v: unknown) => String(v).split("-").reverse().join("/");
const momento = (v: unknown) =>
  new Date(String(v)).toLocaleString("es-AR", { timeZone: zona, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Cómo se escribe cada dato que no es un texto ni una opción. */
const FORMATOS: Record<string, (v: unknown) => string> = {
  fecha_evento: fecha, hasta: fecha, confirmado_en: momento, personas: numero, lote: numero,
  total: pesos, costo_envio: pesos, efectivo: pesos, transferencia: pesos,
  telefono: (v) => telefonoLegible(String(v)), dni: (v) => dniLegible(String(v)) ?? String(v), cuit: (v) => cuitLegible(String(v)) ?? String(v),
};
const DE_FABRICA = [...sistemaDe("pedido"), ...sistemaDe("cliente"), ...sistemaDe("producto")];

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
export function leerCambio(c: Pick<Cambio, "campo" | "anterior" | "nuevo">, propiedades: Propiedad[] = [], sistema: DelSistema[] = DE_FABRICA): CambioLegible {
  const propia = propiedades.find((p) => c.campo === `propiedades.${p.nombre}`);
  if (propia) return { etiqueta: propia.etiqueta, anterior: valorLegible(propia, c.anterior) || undefined, nuevo: valorLegible(propia, c.nuevo) || undefined };
  const p = sistema.find((x) => x.nombre === c.campo);
  const etiqueta = p?.etiqueta ?? c.campo;
  if (c.campo === "detalle") return { etiqueta, lineas: difProductos((c.anterior ?? []) as Linea[], (c.nuevo ?? []) as Linea[]) };
  const leer = (v: unknown) => p?.opciones?.[typeof v === "boolean" ? (v ? "si" : "no") : String(v)] ?? (FORMATOS[c.campo] ?? String)(v);
  const valor = (v: unknown) => (v === null || v === "" ? undefined : leer(v));
  return { etiqueta, anterior: valor(c.anterior), nuevo: valor(c.nuevo) };
}
