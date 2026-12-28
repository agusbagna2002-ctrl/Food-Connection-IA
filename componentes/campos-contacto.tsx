import type { FichaContacto } from "@/src/panel";
import { Campo } from "./formularios";
import { telefonoLegible } from "./formato";

export function CamposContacto({ c }: { c?: FichaContacto }) {
  return (
    <>
      <Campo etiqueta="Nombre" name="nombre" defaultValue={c?.nombre ?? ""} placeholder={c?.nombre_whatsapp ?? ""} />
      <Campo etiqueta="Teléfono" name="telefono" type="tel" defaultValue={telefonoLegible(c?.telefono ?? null)} ayuda="Con código de área, por ejemplo 11 1234-5678" />
      <Campo etiqueta="Mail" name="email" type="email" defaultValue={c?.email ?? ""} />
      <Campo etiqueta="Empresa" name="empresa" defaultValue={c?.empresa ?? ""} />
      <label>Notas<textarea name="notas" rows={3} defaultValue={c?.notas ?? ""} /></label>
    </>
  );
}
