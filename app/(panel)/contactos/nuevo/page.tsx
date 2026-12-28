import { CamposContacto } from "@/componentes/campos-contacto";
import { Formulario } from "@/componentes/formularios";
import { exigirUsuario } from "@/src/sesion";

export default async function Nuevo() {
  await exigirUsuario();
  return <div className="angosto"><h1>Cargar cliente</h1><section className="caja"><Formulario accion="crearContacto" boton="Guardar cliente"><CamposContacto /></Formulario></section></div>;
}
