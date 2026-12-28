import { Importar } from "@/componentes/formularios";
import { exigirUsuario } from "@/src/sesion";

export default async function PaginaImportar() {
  await exigirUsuario();
  return (
    <div className="angosto">
      <h1>Importar planilla</h1>
      <section className="caja">
        <p>Desde Excel o Google Sheets, descargá la planilla como CSV. La primera fila lleva los títulos: nombre, teléfono, mail, empresa y notas. Hace falta al menos teléfono o mail.</p>
        <p className="tenue">Si el cliente ya está cargado, solo se completa lo que le falta. No se pisa ni se duplica nada.</p>
        <Importar />
      </section>
    </div>
  );
}
