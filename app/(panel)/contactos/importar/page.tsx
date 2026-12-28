import Link from "next/link";
import { Importar } from "@/componentes/formularios";
import { exigirPagina } from "@/src/sesion";

export default async function PaginaImportar() {
  await exigirPagina("cargar");
  return (
    <div className="pantalla">
      <div className="titulo"><h1>Importar planilla</h1><Link className="boton secundario" href="/contactos">Volver a Clientes</Link></div>
      <section className="angosta">
        <p>Desde Excel o Google Sheets, descargá la planilla como CSV. La primera fila lleva los títulos: nombre, apellido, celular, mail, DNI, origen, empresa, CUIT y notas. Hace falta al menos celular o mail; las demás columnas pueden faltar.</p>
        <p className="tenue">Si el cliente ya está cargado, solo se completa lo que le falta. No se pisa ni se duplica nada. Un DNI o CUIT mal escrito queda vacío.</p>
        <Importar />
      </section>
    </div>
  );
}
