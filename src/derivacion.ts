import type { Negocio } from "./config";

export type Responsable = "luca" | "administracion" | "nico";

export const NOMBRES: Record<Responsable, string> = {
  luca: "Luca",
  administracion: "Jazmín", // el valor guardado sigue siendo "administracion"
  nico: "Nico",
};

// Reparto de la reunión del 19/12. Lo marcado con "A CONFIRMAR" no está en la minuta.
export const REPARTO = {
  viandas: "luca",
  pedido: "luca",
  cumpleanos_o_fiesta: "administracion",
  evento_empresarial: "administracion",
  espacio_para_evento: "nico",
  casamiento: "administracion", // A CONFIRMAR
  alergia_o_celiaquia: "luca", // A CONFIRMAR
  comprobante_o_pago: "luca", // A CONFIRMAR
  reclamo: "administracion", // A CONFIRMAR
  otro: "administracion", // A CONFIRMAR
} as const satisfies Record<string, Responsable>;

export const ETIQUETAS: Record<Categoria, string> = {
  viandas: "Viandas",
  pedido: "Pedido",
  cumpleanos_o_fiesta: "Cumpleaños o fiesta",
  evento_empresarial: "Evento empresarial",
  espacio_para_evento: "Espacio para evento",
  casamiento: "Casamiento",
  alergia_o_celiaquia: "Alergia o celiaquía",
  comprobante_o_pago: "Pago o comprobante",
  reclamo: "Reclamo",
  otro: "Otro",
};

/** No son pedidos, así que no se ofrecen al cargarlos. La IA los sigue pasando a una persona y quedan en el tablero. */
const APARTE: Categoria[] = ["alergia_o_celiaquia", "reclamo"];
/** Los tipos que se pueden elegir. Si el pedido ya tiene uno de los de aparte, también aparece, para no cambiárselo. */
export const tiposDePedido = (actual?: string, nombres: Record<string, string> = ETIQUETAS): Record<string, string> =>
  Object.fromEntries(Object.entries(nombres).filter(([c]) => c === actual || !APARTE.includes(c as Categoria)));

/** Traduce el "Asunto" del formulario web, aunque cambien un poco los textos. */
export function categoriaDeAsunto(asunto: string): Categoria {
  const a = asunto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const reglas: [RegExp, Categoria][] = [
    [/espacio|salon|rooftop/, "espacio_para_evento"],
    [/casamiento|boda/, "casamiento"],
    [/empresa|corporativ/, "evento_empresarial"],
    [/cumple|fiesta|evento/, "cumpleanos_o_fiesta"],
    [/vianda/, "viandas"],
    [/pedido|producto|take away|pack/, "pedido"],
    [/reclamo|queja/, "reclamo"],
  ];
  return reglas.find(([patron]) => patron.test(a))?.[1] ?? "otro";
}

export type Categoria = keyof typeof REPARTO;
export const CATEGORIAS = Object.keys(REPARTO) as [Categoria, ...Categoria[]];

export function destino(categoria: Categoria, negocio: Negocio): { quien: Responsable; telefono: string } {
  const quien = REPARTO[categoria];
  const telefono = {
    luca: negocio.TELEFONO_LUCA,
    nico: negocio.TELEFONO_NICO,
    administracion: negocio.TELEFONO_ADMINISTRACION,
  }[quien];
  // Si falta el número de alguien, la consulta va a Jazmín (Administración) en lugar de perderse.
  return telefono ? { quien, telefono } : { quien: "administracion", telefono: negocio.TELEFONO_ADMINISTRACION };
}

export function enlace(categoria: Categoria, telefono: string): string {
  const texto = `¡Hola! Vengo del WhatsApp de Food Connection. Mi consulta: ${ETIQUETAS[categoria].toLowerCase()}.`;
  return `https://wa.me/${telefono}?text=${encodeURIComponent(texto)}`;
}
