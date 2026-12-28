export const ESTADOS = {
  nueva: "Nueva", presupuestada: "Presupuestada", esperando_pago: "Confirmar pago",
  confirmada: "Confirmada", entregada: "Entregada", perdida: "Perdida",
} as const;
export type Estado = keyof typeof ESTADOS;
