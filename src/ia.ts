import type Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { hoyEnArgentina, leerCatalogo } from "./catalogo";
import type { Negocio } from "./config";
import { montos } from "./controles";
import { cotizar, type Linea, type MedioPago } from "./cotizador";
import { CATEGORIAS, type Categoria } from "./derivacion";
import type { Base, Entrega } from "./base";
import { FUENTES } from "./fuentes";
import { INSTRUCCIONES } from "./prompt";

export type Turno = {
  texto: string;
  derivar?: { categoria: Categoria; resumen: string; fecha_evento?: string; personas?: number; entrega?: Entrega; horario?: string; direccion?: string };
  datos: { nombre?: string; apellido?: string; email?: string; empresa?: string; origen?: string };
  presupuesto?: { medio: MedioPago; lineas: Linea[]; total: number };
  montosPermitidos: Set<number>;
};

export async function responder(
  claude: Anthropic, db: Base, negocio: Negocio, charla: { rol: "cliente" | "ia"; texto: string }[],
  cargados: string[] = [],
): Promise<Turno> {
  // Un monto vale si salió del catálogo o del cotizador, ahora o en una respuesta anterior ya controlada.
  const turno: Turno = {
    texto: "",
    datos: {},
    montosPermitidos: new Set(charla.filter((m) => m.rol === "ia").flatMap((m) => montos(m.texto))),
  };

  const verCatalogo = betaZodTool({
    name: "ver_catalogo",
    description: "Devuelve los productos y packs vigentes, con su id, qué incluyen y precios. Si tiene lote, se vende de a esa cantidad y el precio es por el lote entero.",
    inputSchema: z.object({}),
    run: async () => {
      const productos = await leerCatalogo(db);
      for (const p of productos) {
        for (const m of [p.efectivo, p.transferencia, ...montos(p.incluye ?? "")]) if (m) turno.montosPermitidos.add(m);
      }
      return JSON.stringify(productos);
    },
  });

  const calcular = betaZodTool({
    name: "calcular_presupuesto",
    description: "Calcula el total estimado de un pedido. Usá los id de ver_catalogo. La cantidad va en unidades: si el lote es 20 y quiere dos cajas, son 40.",
    inputSchema: z.object({
      items: z.array(z.object({ id: z.string(), cantidad: z.number().int().positive().max(10_000) })).min(1),
      medio_pago: z.enum(["efectivo", "transferencia"]),
    }),
    run: async ({ items, medio_pago }) => {
      const r = cotizar(await leerCatalogo(db), items, medio_pago);
      if (r.ok) {
        for (const l of r.lineas) turno.montosPermitidos.add(l.precio).add(l.subtotal);
        turno.montosPermitidos.add(r.total);
        turno.presupuesto = { medio: medio_pago, lineas: r.lineas, total: r.total };
      }
      return JSON.stringify(r);
    },
  });

  const derivar = betaZodTool({
    name: "derivar",
    description: "Pasa la charla a la persona del equipo que corresponde. Después de usarla, despedite en una o dos frases.",
    inputSchema: z.object({
      categoria: z.enum(CATEGORIAS),
      resumen: z.string().describe("Lo que necesita el cliente, con todos los datos que dio. Máximo 400 caracteres."),
      fecha_evento: z.iso.date().optional().describe("Año-mes-día, solo si el cliente la dijo."),
      personas: z.number().int().positive().max(100_000).optional(),
      entrega: z.enum(["retiro", "envio"]).optional(),
      horario: z.string().max(60).optional().describe("El que pidió el cliente, por ejemplo 10:00 hs."),
      direccion: z.string().max(300).optional().describe("Solo para envíos: calle, número, piso y barrio."),
    }),
    run: (pedido) => {
      turno.derivar = pedido;
      return "Listo. El sistema agrega el enlace de la persona al final de tu mensaje.";
    },
  });

  const guardarDatos = betaZodTool({
    name: "guardar_datos",
    description: "Guarda en la ficha los datos que el cliente dio sobre sí mismo.",
    inputSchema: z.object({
      nombre: z.string().max(120).optional().describe("Sin el apellido."),
      apellido: z.string().max(120).optional(),
      email: z.email().max(200).optional(),
      empresa: z.string().max(120).optional(),
      origen: z.enum(FUENTES).optional().describe("Cómo conoció a Food Connection. Solo si lo dijo o si mandó un enlace que lo muestra."),
    }),
    run: (datos) => {
      Object.assign(turno.datos, datos);
      return "Guardado.";
    },
  });

  const desde = charla.findIndex((m) => m.rol === "cliente");
  const final = await claude.beta.messages.toolRunner({
    model: negocio.CLAUDE_MODEL,
    max_tokens: 8000,
    max_iterations: 6,
    output_config: { effort: "medium" },
    system: [
      { type: "text", text: INSTRUCCIONES, cache_control: { type: "ephemeral" } },
      { type: "text", text: `Hoy es ${hoyEnArgentina()} (año-mes-día), hora de Buenos Aires. En la ficha de este cliente ya está cargado: ${cargados.join(", ") || "nada"}.` },
    ],
    tools: [verCatalogo, calcular, derivar, guardarDatos],
    messages: charla.slice(desde).map((m) => ({ role: m.rol === "cliente" ? "user" as const : "assistant" as const, content: m.texto })),
  });
  if (final.stop_reason !== "end_turn") throw new Error(`Claude cortó antes de terminar: ${final.stop_reason}`);
  turno.texto = final.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
  if (!turno.texto && !turno.derivar) throw new Error("Claude no devolvió texto");
  return turno;
}
