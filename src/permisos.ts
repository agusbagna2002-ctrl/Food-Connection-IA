// Qué puede hacer cada persona del equipo. El servidor lo controla en cada acción; la pantalla solo esconde lo que no corresponde.
export const ROLES = { administrador: "Administrador", data_entry: "Data entry", lector: "Lector" } as const;
export type Rol = keyof typeof ROLES;
export const QUE_HACE: Record<Rol, string> = {
  administrador: "Hace todo, y es el único que entra a Ajustes.",
  data_entry: "Carga, edita, confirma pagos y descarga. No puede eliminar.",
  lector: "Solo mira. No carga, no edita ni descarga.",
};

export type Permiso = "cargar" | "borrar" | "ajustes";
const PERMISOS: Record<Rol, Permiso[]> = { administrador: ["cargar", "borrar", "ajustes"], data_entry: ["cargar"], lector: [] };
export const puede = (rol: Rol, permiso: Permiso): boolean => PERMISOS[rol].includes(permiso);
export const SIN_PERMISO: Record<Permiso, string> = {
  cargar: "Tu usuario es de solo lectura. Pedile a un administrador que te cambie el permiso.",
  borrar: "Tu usuario no puede eliminar. Pedíselo a un administrador.",
  ajustes: "Los ajustes los cambia un administrador.",
};
