export type Busqueda = Promise<Record<string, string | string[] | undefined>>;
/** Lo que viene en la dirección de una página, como lo lee una ruta. */
export const leerDireccion = async (q: Busqueda) => new URLSearchParams(Object.entries(await q).flatMap(([c, v]) => (typeof v === "string" ? [[c, v]] : [])));
