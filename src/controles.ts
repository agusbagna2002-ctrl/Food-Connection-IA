// Controles en código: se cumplen aunque la IA se equivoque.

const sinAcentos = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const mencionaAlergia = (texto: string): boolean =>
  /celiac|celiaqu|alergi|gluten|sin tacc|anafila/.test(sinAcentos(texto));

export const pareceConfirmarPago = (texto: string): boolean => {
  const t = sinAcentos(texto);
  return /(?<!no )\b(recibimos|confirmamos|registramos|acreditamos)\s+(tu|el|su)\s+(pago|transferencia|sena)\b/.test(t)
    || /\b(pago|transferencia|sena)\s+(ya\s+)?(esta\s+|fue\s+|quedo\s+)?(confirmad|recibid|acreditad)[oa]/.test(t);
};

/** Montos en pesos: "$135.000", "135.000 pesos", "135 mil", "135 lucas", "135k", "$ 135000". */
export function montos(texto: string): number[] {
  const encontrados: number[] = [];
  const patron = /(\$|ars)?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?(?:\s*(mil|lucas|k)\b)?(\s*pesos)?/gi;
  for (const [, signo, numero, miles, pesos] of texto.matchAll(patron)) {
    if (!signo && !miles && !pesos && !(numero!.includes(".") && numero!.length >= 6)) continue;
    encontrados.push(Number(numero!.replaceAll(".", "")) * (miles ? 1000 : 1));
  }
  return encontrados;
}

export const montosInventados = (texto: string, permitidos: Set<number>): number[] =>
  montos(texto).filter((m) => !permitidos.has(m));
