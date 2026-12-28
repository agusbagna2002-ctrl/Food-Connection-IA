// De dónde vino un cliente ("Origen del contacto" en la ficha).
import { plano } from "./texto";

/** Sugerencias. Se puede escribir cualquier otro. */
export const FUENTES = ["Instagram", "Facebook", "Google", "Página web", "Catálogo online", "WhatsApp", "Recomendación", "Evento", "Ya era cliente"] as const;

/** Lo que manda Meta en el primer mensaje de quien tocó un anuncio. Los enlaces comunes de WhatsApp no informan nada. */
export type Anuncio = { source_url?: string; headline?: string; body?: string };

// WhatsApp no avisa qué botón tocó alguien: solo se sabe por el texto que ese botón deja escrito.
// Los textos de cada enlace están en el README; si se cambia uno, hay que cambiarlo también acá.
const TEXTOS: [RegExp, (typeof FUENTES)[number]][] = [
  [/\bvengo (del|desde el) catalogo\b/, "Catálogo online"],
  // los que ya deja escritos cateringfc.club: su botón de WhatsApp y el aviso después de mandar un pedido
  [/\b(queria|quiero|quisiera) hacer(les)? una consulta sobre el catering\b/, "Catálogo online"],
  [/\bacabo de enviar un presupuesto desde la web\b/, "Catálogo online"],
  [/\bvengo (de|desde) la (pagina|web)\b/, "Página web"],
  [/\bvengo (de|desde) instagram\b/, "Instagram"],
  [/\bvengo (de|desde) facebook\b/, "Facebook"],
  [/\bvengo (de|desde) google\b/, "Google"],
  [/\bquisiera consultar el precio de las promos familiares\b/, "Página web"], // el botón que ya está en foodconnection.com.ar
];

const enInstagram = (url = "") => /^https?:\/\/([\w-]+\.)*instagram\.com(\/|$)/i.test(url);

/** Undefined si no hay forma de saberlo: mejor vacío que inventado. */
export function fuenteDe(texto: string, anuncio?: Anuncio): string | undefined {
  if (anuncio) return enInstagram(anuncio.source_url) ? "Anuncio de Instagram" : "Anuncio de Facebook o Instagram";
  const t = plano(texto);
  return TEXTOS.find(([patron]) => patron.test(t))?.[1];
}

export const notaDeAnuncio = (a: Anuncio): string =>
  [`Escribió desde un anuncio${a.headline ? `: "${a.headline.slice(0, 200)}"` : ""}`, a.source_url?.slice(0, 500)].filter(Boolean).join("\n");
