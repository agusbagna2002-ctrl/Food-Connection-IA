import type { Producto } from "./catalogo";

export type MedioPago = "efectivo" | "transferencia";
export type Linea = { id: string; nombre: string; cantidad: number; precio: number; subtotal: number };

/** Cuántas unidades cubre el precio: 1, o el tamaño del lote. */
export const loteDe = (l: Linea): number => (l.subtotal ? Math.max(1, Math.round((l.precio * l.cantidad) / l.subtotal)) : 1);
export type Resultado = { ok: true; lineas: Linea[]; total: number } | { ok: false; motivo: string };

// El total sale siempre de acá. La IA nunca hace la cuenta.
export function cotizar(
  productos: Producto[], pedido: { id: string; cantidad: number }[], medio: MedioPago,
): Resultado {
  const juntos = new Map<string, number>();
  for (const { id, cantidad } of pedido) juntos.set(id, (juntos.get(id) ?? 0) + cantidad);
  const lineas: Linea[] = [];
  for (const [id, cantidad] of juntos) {
    const p = productos.find((x) => x.id === id);
    if (!p) return { ok: false, motivo: `"${id}" no existe o ya no está vigente.` };
    if (p.lote && cantidad % p.lote) {
      return { ok: false, motivo: `${p.nombre} se vende de a ${p.lote} ${p.unidad ?? "unidades"}.` };
    }
    const precio = p[medio];
    if (precio === null) {
      return { ok: false, motivo: `${p.nombre} no tiene precio publicado en ${medio}. Lo tiene que pasar una persona.` };
    }
    lineas.push({ id: p.id, nombre: p.nombre, cantidad, precio, subtotal: precio * (cantidad / (p.lote ?? 1)) });
  }
  if (!lineas.length) return { ok: false, motivo: "El pedido está vacío." };
  return { ok: true, lineas, total: lineas.reduce((s, l) => s + l.subtotal, 0) };
}
