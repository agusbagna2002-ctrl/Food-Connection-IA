/**
 * Pasa un teléfono al formato de WhatsApp, solo números. Sin código de país se toma como argentino.
 * "11 1234-5678", "011 15 1234-5678" y "+54 9 11 1234-5678" dan 5491112345678.
 */
export function normalizarTelefono(crudo: string): string | undefined {
  const internacional = /^\s*(\+|00)/.test(crudo);
  let n = crudo.replace(/\D/g, "").replace(/^0+/, "");
  if (!internacional || n.startsWith("54")) {
    if (n.startsWith("54") && n.length >= 12) n = n.slice(2);
    n = n.replace(/^0/, "");
    if (n.length === 11 && n.startsWith("9")) n = n.slice(1);
    if (n.length === 12) n = n.replace(/^(11|\d{3}|\d{4})15(?=\d{6,8}$)/, "$1");
    return n.length === 10 ? `549${n}` : undefined;
  }
  return n.length >= 8 && n.length <= 15 ? n : undefined;
}

export const telefonoLegible = (t: string | null) =>
  !t ? "" : /^54911\d{8}$/.test(t) ? `11 ${t.slice(5, 9)}-${t.slice(9)}` : `+${t}`;
