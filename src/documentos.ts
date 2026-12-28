const digitos = (t: string) => t.replace(/[.\-\s]/g, "");

/** Solo números, 7 u 8. */
export const normalizarDni = (t: string): string | undefined => (/^\d{7,8}$/.test(digitos(t)) ? digitos(t) : undefined);

/** CUIT o CUIL: once números, y el último tiene que dar con la cuenta de AFIP. Así se ataja un error de tipeo. */
export function normalizarCuit(t: string): string | undefined {
  const n = digitos(t);
  if (!/^\d{11}$/.test(n)) return undefined;
  const suma = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((s, peso, i) => s + peso * Number(n[i]), 0);
  return (11 - (suma % 11)) % 11 === Number(n[10]) ? n : undefined;
}

export const dniLegible = (n: string | null) => (n ? Number(n).toLocaleString("es-AR") : "");
export const cuitLegible = (n: string | null) => (n ? `${n.slice(0, 2)}-${n.slice(2, 10)}-${n.slice(10)}` : "");
