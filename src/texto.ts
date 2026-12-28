/** Sin tildes ni mayúsculas, para buscar. */
export const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
