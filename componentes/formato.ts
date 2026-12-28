import { telefonoLegible } from "@/src/telefono";

const zona = "America/Argentina/Buenos_Aires";
export const pesos = (n: number | null | undefined) => (n == null ? "Sin precio" : `$${n.toLocaleString("es-AR")}`);
/** Un número de los tableros. Los días de menos de uno se dicen en horas o minutos. */
export const legible = (n: number | null, formato: "pesos" | "cantidad" | "dias"): string => {
  if (n === null) return "Sin datos";
  if (formato === "pesos") return n < 0 ? `-${pesos(Math.round(-n))}` : pesos(Math.round(n));
  if (formato === "cantidad") return n.toLocaleString("es-AR");
  if (n >= 1) return `${n.toLocaleString("es-AR", { maximumFractionDigits: 1 })} ${n < 1.05 ? "día" : "días"}`;
  return n * 24 >= 1 ? `${Math.round(n * 24)} h` : `${Math.max(1, Math.round(n * 1440))} min`;
};
export const dia = (d: Date | string) =>
  typeof d === "string" && d.length === 10 ? d.split("-").reverse().join("/") : new Date(d).toLocaleDateString("es-AR", { timeZone: zona, day: "2-digit", month: "2-digit", year: "numeric" });
export const diaYHora = (d: Date | string) =>
  new Date(d).toLocaleString("es-AR", { timeZone: zona, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const entregaLegible = (c: { entrega: string | null; horario: string | null; direccion: string | null }) =>
  [c.entrega === "envio" ? "Envío" : c.entrega === "retiro" ? "Retira en San Telmo" : null, c.horario, c.direccion].filter(Boolean).join(" · ");
export const ORIGENES: Record<string, string> = { manual: "Cargado a mano", planilla: "Planilla", whatsapp: "WhatsApp", catalogo: "Catálogo", formulario: "Formulario web" };
export const TIPOS: Record<string, string> = { particular: "Particular", empresa: "Empresa" };
export { telefonoLegible };
export { plano } from "@/src/texto";
export const enWhatsApp = (t: string) => `https://wa.me/${t}`;
export const nombreDe = (c: { nombre: string | null; apellido: string | null; nombre_whatsapp: string | null; telefono: string | null; email: string | null }) =>
  [c.nombre, c.apellido].filter(Boolean).join(" ") || c.nombre_whatsapp || telefonoLegible(c.telefono) || c.email || "Sin nombre";
