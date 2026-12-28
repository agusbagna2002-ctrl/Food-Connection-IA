import Link from "next/link";
import { ORIGENES, pesos, telefonoLegible } from "@/componentes/formato";
import { buscarContactos, POR_PAGINA } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

export default async function Contactos({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await exigirUsuario();
  const { q = "", origen = "", p } = await searchParams;
  const pagina = Math.min(Math.max(1, Math.trunc(Number(p)) || 1), 100_000);
  const filas = await buscarContactos(base(), q.trim().slice(0, 100), origen, pagina);
  const ir = (n: number) => `/contactos?${new URLSearchParams({ q, origen, p: String(n) })}`;
  return (
    <>
      <div className="titulo">
        <h1>Clientes</h1>
        <div className="filtros">
          <Link href="/contactos/nuevo" className="boton">Cargar cliente</Link>
          <Link href="/contactos/importar">Importar planilla</Link>
          <a href="/api/exportar/contactos">Descargar</a>
        </div>
      </div>
      <form className="buscador">
        <input name="q" type="search" placeholder="Nombre, teléfono, mail o empresa" aria-label="Buscar" defaultValue={q} />
        <select name="origen" aria-label="Origen" defaultValue={origen}>
          <option value="">Todos los orígenes</option>
          {Object.entries(ORIGENES).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <button>Buscar</button>
      </form>
      <div className="caja tabla">
        <table>
          <thead><tr><th>Nombre</th><th>Teléfono</th><th>Mail</th><th>Empresa</th><th>Origen</th><th>Consultas</th><th>Compró</th></tr></thead>
          <tbody>
            {filas.slice(0, POR_PAGINA).map((c) => (
              <tr key={c.id}>
                <td><Link href={`/contactos/${c.id}`}>{c.nombre}</Link></td><td className="tel">{telefonoLegible(c.telefono)}</td><td>{c.email}</td><td>{c.empresa}</td>
                <td>{ORIGENES[c.origen]}</td><td>{c.consultas}</td><td>{c.comprado ? pesos(c.comprado) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filas.length && <p className="tenue vacio">No hay clientes para mostrar.</p>}
      </div>
      <div className="filtros">
        {pagina > 1 && <Link href={ir(pagina - 1)}>Anteriores</Link>}
        {filas.length > POR_PAGINA && <Link href={ir(pagina + 1)}>Siguientes</Link>}
      </div>
    </>
  );
}
