// Cada métrica se define una sola vez, acá. El número sale de sumar su lista de pedidos: la pantalla muestra el número y,
// al tocarlo, esa misma lista. Todo es en días de Buenos Aires y sin tocar la base.
import { ESTADOS, type Estado } from "./estados";
import type { Consulta } from "./panel";
import { sistemaDe, textosDe, type Textos } from "./sistema";

/** Un cambio de etapa: de cuál salió, a cuál pasó y cuándo. */
export type Paso = { de: Estado | null; a: Estado; cuando: Date };
export type Pedido = Consulta & { creado_dia: string; confirmado_dia: string | null };
export type Formato = "pesos" | "cantidad" | "dias";
export type Cifra = {
  clave: string; nombre: string; explica: string; formato: Formato; promedio: boolean;
  /** Sin pedidos, un promedio no existe. */
  valor: number | null;
  /** Lo que forma el número: cada pedido con lo que aporta. */
  lista: { pedido: Pedido; aporte: number; nota?: string }[];
};

const VENDIDOS: Estado[] = ["confirmada", "entregada"];
const ABIERTOS: Estado[] = ["nueva", "presupuestada", "esperando_pago"];
/** No son pedidos: quedan afuera de la conversión y del embudo. */
const NO_SON_PEDIDOS = ["reclamo", "alergia_o_celiaquia", "comprobante_o_pago"];
const RECORRIDO = ["nueva", "presupuestada", "esperando_pago", "confirmada", "entregada"] as const;
export const SIN_DEFINIR = "sin_definir";
const DIA = 86_400_000;

export const sumarDias = (dia: string, n: number) => new Date(Date.parse(dia) + n * DIA).toISOString().slice(0, 10);
const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / DIA) + 1;
const corta = (dia: string) => dia.split("-").reverse().slice(0, 2).join("/");
export const tramo = (p: Periodo) => (p.desde === p.hasta ? corta(p.desde) : `${corta(p.desde)} al ${corta(p.hasta)}`);

// ---------- Filtros, que viven en la dirección de la página

export const FILTROS = ["categoria", "origen", "responsable", "tipo"] as const;
export type FiltrosPedido = Partial<Record<(typeof FILTROS)[number], string>>;
export type Periodo = { desde: string; hasta: string };
export const PERIODOS = {
  mes: "Este mes", semana: "Últimos 7 días", treinta: "Últimos 30 días", pasado: "El mes pasado", noventa: "Últimos 90 días", anio: "Este año", doce: "Últimos 12 meses", otro: "Elegir fechas",
} as const;
export type ClavePeriodo = keyof typeof PERIODOS;
export const TRAMOS = { hoy: "Hoy", manana: "Mañana", semana: "Próximos 7 días" } as const;
export type Tramo = keyof typeof TRAMOS;

type Direccion = Pick<URLSearchParams, "get">;
export const leerFiltros = (q: Direccion): FiltrosPedido =>
  Object.fromEntries(FILTROS.map((f) => [f, q.get(f)?.slice(0, 100)]).filter(([, v]) => v));
export const leerTramo = (q: Direccion): Tramo => {
  const v = q.get("dias");
  return v && Object.hasOwn(TRAMOS, v) ? (v as Tramo) : "semana";
};

const fecha = (v: string | null) => {
  if (!v || !/^20\d\d-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v))) return undefined;
  return new Date(v).toISOString().slice(0, 10) === v ? v : undefined;
};
export function leerPeriodo(q: Direccion, hoy: string): Periodo & { clave: ClavePeriodo } {
  const v = q.get("periodo");
  const clave = v && Object.hasOwn(PERIODOS, v) ? (v as ClavePeriodo) : "mes";
  const primero = `${hoy.slice(0, 7)}-01`;
  if (clave === "otro") {
    const [a, b] = [fecha(q.get("desde")), fecha(q.get("hasta"))];
    const [desde, hasta] = [a ?? b ?? primero, b ?? (a && a > hoy ? a : hoy)];
    return desde <= hasta ? { clave, desde, hasta } : { clave, desde: hasta, hasta: desde };
  }
  const finPasado = sumarDias(primero, -1);
  const desde = {
    mes: primero, semana: sumarDias(hoy, -6), treinta: sumarDias(hoy, -29), noventa: sumarDias(hoy, -89),
    pasado: `${finPasado.slice(0, 7)}-01`, anio: `${hoy.slice(0, 4)}-01-01`, doce: sumarDias(hoy, -364),
  }[clave];
  return { clave, desde, hasta: clave === "pasado" ? finPasado : hoy };
}
/** Los mismos días, justo antes. */
export const periodoAnterior = ({ desde, hasta }: Periodo): Periodo =>
  ({ desde: sumarDias(desde, -diasEntre(desde, hasta)), hasta: sumarDias(desde, -1) });

const cumple = (f: FiltrosPedido) => (p: Pedido) => FILTROS.every((c) => !f[c] || (p[c] ?? SIN_DEFINIR) === f[c]);
const en = (dia: string | null, p: Periodo) => dia !== null && dia >= p.desde && dia <= p.hasta;

// ---------- Armado

/** Guarda cada cifra por su clave, para encontrar después la lista que la forma. */
function cuaderno() {
  const cifras = new Map<string, Cifra>();
  const anotar = (
    clave: string, nombre: string, explica: string, formato: Formato, pedidos: Pedido[],
    { aporta = () => 1, promedio = false, nota }: { aporta?: (p: Pedido) => number; promedio?: boolean; nota?: (p: Pedido) => string | undefined } = {},
  ): Cifra => {
    const lista = pedidos.map((pedido) => ({ pedido, aporte: aporta(pedido), nota: nota?.(pedido) }));
    const suma = lista.reduce((s, x) => s + x.aporte, 0);
    const c = { clave, nombre, explica, formato, promedio, lista, valor: promedio ? (lista.length ? suma / lista.length : null) : suma };
    cifras.set(clave, c);
    return c;
  };
  return { cifras, anotar };
}

const agrupar = (pedidos: Pedido[], por: (p: Pedido) => Iterable<string>) => {
  const grupos = new Map<string, Pedido[]>();
  for (const p of pedidos) for (const g of new Set(por(p))) grupos.set(g, [...(grupos.get(g) ?? []), p]);
  return [...grupos];
};
const lineasDe = (p: Pedido, nombre: string) => (p.detalle ?? []).filter((l) => l.nombre === nombre);
const unidades = (nombre: string) => (p: Pedido) => lineasDe(p, nombre).reduce((s, l) => s + l.cantidad, 0);
const productosDe = (p: Pedido) => (p.detalle ?? []).map((l) => l.nombre);
const sumaProductos = (p: Pedido) => (p.detalle ?? []).reduce((s, l) => s + l.subtotal, 0);
/** Lo que se cobra menos lo que suman los productos. Cero si coincide o si falta alguno de los dos. */
export const diferencia = (p: Pedido) => (p.total !== null && p.detalle?.length ? p.total - sumaProductos(p) : 0);

// ---------- Ventas

const ENTRADAS: Record<string, string> = { whatsapp: "WhatsApp", catalogo: "Catálogo", formulario: "Formulario web", manual: "Cargado a mano" };
const DE_FABRICA = textosDe(sistemaDe("pedido"));
export const PRINCIPALES = 10;

/** Días seguidos hasta un mes, semanas hasta seis meses y después meses. */
function partes(p: Periodo): { nombre: string; tramo: Periodo }[] {
  const dias = diasEntre(p.desde, p.hasta);
  const r: { nombre: string; tramo: Periodo }[] = [];
  for (let desde = p.desde; desde <= p.hasta;) {
    const mes = desde.slice(0, 7);
    const fin = dias <= 31 ? desde : dias <= 184 ? sumarDias(desde, 6) : sumarDias(`${sumarDias(`${mes}-28`, 4).slice(0, 7)}-01`, -1);
    const hasta = fin < p.hasta ? fin : p.hasta;
    r.push({ nombre: dias <= 184 ? corta(desde) : `${mes.slice(5)}/${mes.slice(2, 4)}`, tramo: { desde, hasta } });
    desde = sumarDias(hasta, 1);
  }
  return r;
}

/** Cuánto estuvo en cada etapa de la que ya salió. Si falta un paso en el medio, ese tramo no se cuenta. */
export function estadias(creado: Date, pasos: Paso[]): Partial<Record<Estado, number>> {
  const r: Partial<Record<Estado, number>> = {};
  let [etapa, desde] = [pasos[0]?.de ?? null, new Date(creado).getTime()];
  for (const p of pasos) {
    const cuando = new Date(p.cuando).getTime();
    if (etapa && etapa === p.de) r[etapa] = (r[etapa] ?? 0) + Math.max(0, cuando - desde) / DIA;
    [etapa, desde] = [p.a, cuando];
  }
  return r;
}

export function ventas(todos: Pedido[], pasos: Map<string, Paso[]>, periodo: Periodo, filtros: FiltrosPedido, textos: Textos = DE_FABRICA) {
  const { cifras, anotar } = cuaderno();
  const pedidos = todos.filter(cumple(filtros));
  const vendidosEn = (t: Periodo) => pedidos.filter((p) => VENDIDOS.includes(p.estado) && en(p.confirmado_dia, t));

  const total = { aporta: (p: Pedido) => p.total ?? 0, nota: (p: Pedido) => (p.total === null ? "Sin total cargado" : undefined) };
  const principales = (t: Periodo, sufijo = "", cuando = "") => {
    const base = vendidosEn(t);
    return {
      vendido: anotar(`vendido${sufijo}`, `Vendido${cuando}`, "Suma del total de los pedidos confirmados o entregados, según el día en que se confirmó el pago. No incluye el envío.", "pesos", base, total),
      pedidos: anotar(`pedidos${sufijo}`, `Pedidos confirmados${cuando}`, "Cuántos pedidos se confirmaron en esos días y siguen confirmados o ya se entregaron.", "cantidad", base),
      ticket: anotar(`ticket${sufijo}`, `Ticket promedio${cuando}`, "Lo vendido dividido por los pedidos confirmados que tienen total. No incluye el envío.", "pesos", base.filter((p) => p.total !== null), { aporta: (p) => p.total!, promedio: true }),
      envio: anotar(`envio${sufijo}`, `Envíos${cuando}`, "Lo que se cobró de envío en los pedidos confirmados. Va aparte de lo vendido.", "pesos", base.filter((p) => p.costo_envio), { aporta: (p) => p.costo_envio! }),
    };
  };
  const vendidos = vendidosEn(periodo);
  const anterior = periodoAnterior(periodo);

  const grupo = (clave: string, titulo: string, explica: string, por: (p: Pedido) => string, nombre: (g: string, p: Pedido) => string, tope?: number) => ({
    titulo, explica,
    cifras: agrupar(vendidos, (p) => [por(p)]).map(([g, suyos]) => anotar(`${clave}:${g}`, nombre(g, suyos[0]!), explica, "pesos", suyos, total))
      .sort((a, b) => b.valor! - a.valor! || b.lista.length - a.lista.length).slice(0, tope),
  });

  const entraron = pedidos.filter((p) => en(p.creado_dia, periodo) && !NO_SON_PEDIDOS.includes(p.categoria));
  // Hasta dónde llegó: su etapa de hoy o, si se perdió, la más avanzada por la que pasó.
  const llego = (p: Pedido) => Math.max(0, ...(p.estado === "perdida" ? (pasos.get(p.id) ?? []).flatMap((x) => [x.de, x.a]) : [p.estado])
    .map((e) => RECORRIDO.indexOf(e as (typeof RECORRIDO)[number])));
  const tiempos = new Map(entraron.map((p) => [p.id, estadias(p.creado, pasos.get(p.id) ?? [])]));

  return {
    cifras, periodo, anterior,
    actual: principales(periodo),
    antes: principales(anterior, ":antes", ", período anterior"),
    sinTotal: anotar("sin_total", "Confirmados sin total", "Pedidos confirmados a los que les falta el total. Suman cero en lo vendido.", "cantidad", vendidos.filter((p) => p.total === null)),
    diferencias: anotar("diferencias", "Diferencias con los productos", "Pedidos confirmados donde el total no es igual a la suma de sus productos. Es el total menos esa suma, y no se corrige solo.", "pesos",
      vendidos.filter((p) => diferencia(p) !== 0), { aporta: diferencia }),
    conversion: {
      entraron: anotar("entraron", "Pedidos que entraron", "Pedidos creados en esos días. No cuenta reclamos, alergias ni comprobantes.", "cantidad", entraron),
      confirmados: anotar("convertidos", "Terminaron en venta", "De los pedidos creados en esos días, los que hoy están confirmados o entregados.", "cantidad", entraron.filter((p) => VENDIDOS.includes(p.estado))),
    },
    evolucion: partes(periodo).map((x) => ({ eje: x.nombre, ...anotar(`dia:${x.tramo.desde}`, tramo(x.tramo), "Vendido en esos días, según cuándo se confirmó el pago.", "pesos", vendidos.filter((p) => en(p.confirmado_dia, x.tramo)), total) })),
    grupos: [
      grupo("categoria", textos.etiqueta("categoria"), "Vendido según el tipo de pedido.", (p) => p.categoria, (g) => textos.opciones("categoria")[g] ?? g),
      grupo("origen", "Entrada", "Vendido según por dónde entró el pedido.", (p) => p.origen, (g) => ENTRADAS[g] ?? g),
      grupo("responsable", textos.etiqueta("responsable"), "Vendido según quién tiene a cargo el pedido.", (p) => p.responsable, (g) => textos.opciones("responsable")[g] ?? g),
      grupo("tipo", textos.etiqueta("tipo"), "Vendido según lo que dice el pedido o, si no dice, el cliente.", (p) => p.tipo ?? SIN_DEFINIR, (g) => (g === SIN_DEFINIR ? "Sin definir" : textos.opciones("tipo")[g] ?? g)),
      grupo("cliente", "Clientes principales", `Los ${PRINCIPALES} clientes con más vendido.`, (p) => p.contacto_id, (_, p) => p.contacto, PRINCIPALES),
    ],
    productos: {
      titulo: "Productos principales", explica: `Los ${PRINCIPALES} con más vendido, según el precio de cada producto en el pedido. Los pedidos sin productos cargados no aparecen.`,
      cifras: agrupar(vendidos, productosDe).map(([g, suyos]) => ({
        ...anotar(`producto:${g}`, g, "Lo que suma este producto en los pedidos confirmados, según el precio que tenía en cada uno.", "pesos", suyos,
          { aporta: (p) => lineasDe(p, g).reduce((s, l) => s + l.subtotal, 0), nota: (p) => `${unidades(g)(p)} u.` }),
        unidades: suyos.reduce((s, p) => s + unidades(g)(p), 0),
      })).sort((a, b) => b.valor! - a.valor!).slice(0, PRINCIPALES),
    },
    embudo: RECORRIDO.map((e, i) => ({
      etapa: e,
      llegaron: anotar(`etapa:${e}`, i ? `Llegaron a ${ESTADOS[e]}` : "Entraron", i
        ? "Pedidos creados en esos días que están en esta etapa o en una posterior. Los perdidos cuentan hasta donde llegaron."
        : "Pedidos creados en esos días. No cuenta reclamos, alergias ni comprobantes.", "cantidad", entraron.filter((p) => llego(p) >= i)),
      tiempo: e === "entregada" ? undefined : anotar(`tiempo:${e}`, `Tiempo en ${ESTADOS[e]}`, "Promedio de los pedidos que ya salieron de esta etapa. Los que siguen ahí no cuentan.", "dias",
        entraron.filter((p) => tiempos.get(p.id)![e] !== undefined), { aporta: (p) => tiempos.get(p.id)![e]!, promedio: true }),
    })),
  };
}

// ---------- Operación

/** La primera hora que dice el horario, en minutos. Undefined si no se entiende. */
export function horaDe(horario: string | null): number | undefined {
  const m = horario?.toLowerCase().match(/(?<![\d/])(\d{1,2})(?:[:.](\d{2}))?(?![\d/])/);
  if (!m) return undefined;
  const [h, min] = [Number(m[1]), Number(m[2] ?? 0)];
  if (h > 23 || min > 59) return undefined;
  return (h < 12 && /\bp\.?\s?m\b|tarde|noche/.test(horario!.toLowerCase()) ? h + 12 : h) * 60 + min;
}

const ENTREGAS = { retiro: "Retiro", envio: "Envío", [SIN_DEFINIR]: "Sin definir" } as const;
export type FormaEntrega = keyof typeof ENTREGAS;
const falta = (p: Pedido) => [
  !p.fecha_evento && "fecha", !p.horario && "horario", !p.entrega && "retiro o envío", p.entrega === "envio" && !p.direccion && "dirección",
].filter(Boolean).join(", ");

export function operacion(todos: Pedido[], hoy: string, dias: Tramo, filtros: FiltrosPedido, textos: Textos = DE_FABRICA) {
  const { cifras, anotar } = cuaderno();
  const pedidos = todos.filter(cumple(filtros));
  const TRAMO: Record<Tramo, Periodo> = {
    hoy: { desde: hoy, hasta: hoy }, manana: { desde: sumarDias(hoy, 1), hasta: sumarDias(hoy, 1) }, semana: { desde: hoy, hasta: sumarDias(hoy, 6) },
  };
  const hora = (p: Pedido) => horaDe(p.horario) ?? Infinity;
  const entregasEn = (t: Tramo) => pedidos.filter((p) => VENDIDOS.includes(p.estado) && en(p.fecha_evento, TRAMO[t]))
    .sort((a, b) => a.fecha_evento!.localeCompare(b.fecha_evento!) || (hora(a) === hora(b) ? Number(a.id) - Number(b.id) : hora(a) - hora(b)));
  const formas = Object.entries(textos.opciones("entrega", ENTREGAS)) as [FormaEntrega, string][];
  const entregas = (Object.keys(TRAMOS) as Tramo[]).map((t) => {
    const suyos = entregasEn(t);
    const explica = "Pedidos confirmados o ya entregados, según la fecha del pedido.";
    return {
      tramo: t,
      total: anotar(`entregas:${t}`, `Entregas, ${TRAMOS[t].toLowerCase()}`, `${explica}${t === "semana" ? " Cuenta hoy y los seis días que siguen." : ""}`, "cantidad", suyos),
      formas: formas.map(([f, nombre]) => anotar(`entregas:${t}:${f}`, `${nombre}, ${TRAMOS[t].toLowerCase()}`, explica, "cantidad", suyos.filter((p) => (p.entrega ?? SIN_DEFINIR) === f)))
        .filter((c, i) => i < 2 || c.valor),
    };
  });

  const elegidos = entregasEn(dias);
  const agenda = agrupar(elegidos, (p) => [p.fecha_evento!]).map(([dia, suyos]) => ({
    dia, formas: formas.map(([forma, nombre]) => ({ forma, nombre, pedidos: suyos.filter((p) => (p.entrega ?? SIN_DEFINIR) === forma).map((p) => ({ ...p, clara: horaDe(p.horario) !== undefined })) }))
      .filter((f) => f.forma !== SIN_DEFINIR || f.pedidos.length),
  }));

  const porHacer = elegidos.filter((p) => p.estado === "confirmada");
  const en72 = { desde: hoy, hasta: sumarDias(hoy, 3) };
  const cuando = { nota: (p: Pedido) => `Para el ${corta(p.fecha_evento!)}` };
  return {
    cifras, entregas, agenda,
    preparar: agrupar(porHacer, productosDe)
      .map(([g, suyos]) => anotar(`preparar:${g}`, g, `Unidades a preparar, ${TRAMOS[dias].toLowerCase()}. Solo pedidos confirmados que todavía no se entregaron.`, "cantidad", suyos, { aporta: unidades(g), ...cuando }))
      .sort((a, b) => b.valor! - a.valor! || a.nombre.localeCompare(b.nombre, "es")),
    sinProductos: anotar("preparar_sin_productos", "Confirmados sin productos cargados", "Hay que abrirlos para ver qué llevan: no suman en las cantidades a preparar.", "cantidad", porHacer.filter((p) => !p.detalle?.length), cuando),
    alertas: [
      anotar("alerta:vencidos", "Con fecha vencida, sin entregar", "La fecha ya pasó y no están en Entregada ni en Perdida.", "cantidad",
        pedidos.filter((p) => p.fecha_evento && p.fecha_evento < hoy && [...ABIERTOS, "confirmada"].includes(p.estado)), cuando),
      anotar("alerta:abiertos", "Sin confirmar, a menos de 72 horas", "Pedidos en Nueva, Presupuestada o Confirmar pago con fecha de hoy a tres días.", "cantidad",
        pedidos.filter((p) => ABIERTOS.includes(p.estado) && en(p.fecha_evento, en72)), cuando),
      anotar("alerta:incompletos", "Confirmados con datos sin cargar", "Confirmados sin fecha, sin horario, sin retiro o envío, o con envío y sin dirección.", "cantidad",
        pedidos.filter((p) => p.estado === "confirmada" && falta(p)), { nota: (p) => `Falta: ${falta(p)}` }),
    ],
  };
}
