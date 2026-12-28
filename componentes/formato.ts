const zona = "America/Argentina/Buenos_Aires";
export const pesos = (n: number | null | undefined) => (n == null ? "Sin precio" : `$${n.toLocaleString("es-AR")}`);
export const dia = (d: Date | string) =>
  typeof d === "string" && d.length === 10 ? d.split("-").reverse().join("/") : new Date(d).toLocaleDateString("es-AR", { timeZone: zona, day: "2-digit", month: "2-digit", year: "numeric" });
export const diaYHora = (d: Date | string) =>
  new Date(d).toLocaleString("es-AR", { timeZone: zona, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const telefonoLegible = (t: string | null) =>
  !t ? "" : /^54911\d{8}$/.test(t) ? `11 ${t.slice(5, 9)}-${t.slice(9)}` : `+${t}`;
export const entregaLegible = (c: { entrega: string | null; horario: string | null; direccion: string | null }) =>
  [c.entrega === "envio" ? "Envío" : c.entrega === "retiro" ? "Retira en San Telmo" : null, c.horario, c.direccion].filter(Boolean).join(" · ");
export const ORIGENES: Record<string, string> = { manual: "Cargado a mano", planilla: "Planilla", whatsapp: "WhatsApp", formulario: "Web" };
export const TIPOS: Record<string, string> = { particular: "Particular", empresa: "Empresa" };
export { plano } from "@/src/texto";
export const enWhatsApp = (t: string) => `https://wa.me/${t}`;
export const nombreDe = (c: { nombre: string | null; apellido: string | null; nombre_whatsapp: string | null; telefono: string | null; email: string | null }) =>
  [c.nombre, c.apellido].filter(Boolean).join(" ") || c.nombre_whatsapp || telefonoLegible(c.telefono) || c.email || "Sin nombre";
