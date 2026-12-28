import Link from "next/link";
import { BotonNuevoCliente, ListaClientes } from "@/componentes/lista-clientes";
import { buscarContactos, fuentes, POR_PAGINA } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export default async function Contactos({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await exigirUsuario();
  const { q: crudo = "", origen = "", tipo = "", p: pagina } = await searchParams;
  const q = crudo.trim().slice(0, 100);
  const p = Math.min(Math.max(1, Math.trunc(Number(pagina)) || 1), 100_000);
  const db = base();
  const [filas, usadas] = await Promise.all([buscarContactos(db, q, origen, p, tipo), fuentes(db)]);
  return (
    <div className="pantalla">
      <div className="titulo">
        <h1>Clientes</h1>
        <div className="botones">
          <Link className="boton secundario" href="/contactos/importar">Importar planilla</Link>
          <a className="boton secundario" href="/api/exportar/contactos">Descargar</a>
          <BotonNuevoCliente />
        </div>
      </div>
      <ListaClientes filas={filas.slice(0, POR_PAGINA)} hayMas={filas.length > POR_PAGINA} filtros={{ q, origen, tipo, p }} fuentes={usadas} />
    </div>
  );
}
