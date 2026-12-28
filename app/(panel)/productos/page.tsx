import { Campo, Formulario } from "@/componentes/formularios";
import { FiltrarLista } from "@/componentes/filtrar-lista";
import { dia, pesos } from "@/componentes/formato";
import { hoyEnArgentina } from "@/src/catalogo";
import { todosLosProductos, type FilaProducto } from "@/src/panel";
import { base } from "@/src/servicios";
import { exigirUsuario } from "@/src/sesion";

function Campos({ p }: { p?: FilaProducto }) {
  return (
    <>
      <input type="hidden" name="id" value={p?.id ?? ""} />
      <div className="fila">
        <Campo etiqueta="Nombre" name="nombre" defaultValue={p?.nombre ?? ""} required />
        <Campo etiqueta="Rubro" name="rubro" list="rubros" defaultValue={p?.rubro ?? ""} ayuda="Agrupa la página de pedidos" />
      </div>
      <label>Qué incluye o de qué se trata<textarea name="incluye" rows={3} defaultValue={p?.incluye ?? ""} /></label>
      <div className="fila">
        <Campo etiqueta="Precio en efectivo ($)" name="efectivo" inputMode="numeric" defaultValue={p?.efectivo ?? ""} ayuda="Ya con el descuento" />
        <Campo etiqueta="Precio por transferencia ($)" name="transferencia" inputMode="numeric" defaultValue={p?.transferencia ?? ""} />
      </div>
      <div className="fila">
        <Campo etiqueta="Para cuántas personas" name="personas" inputMode="numeric" defaultValue={p?.personas ?? ""} />
        <Campo etiqueta="Se vende de a" name="lote" inputMode="numeric" defaultValue={p?.lote ?? ""} ayuda="Si es 20, el precio es por las 20" />
        <Campo etiqueta="Unidad" name="unidad" defaultValue={p?.unidad ?? ""} />
        <Campo etiqueta="Vigente hasta" name="hasta" type="date" defaultValue={p?.hasta ?? ""} />
      </div>
      <label className="tilde"><input type="checkbox" name="activo" defaultChecked={p?.activo ?? true} /> Se ofrece ahora</label>
    </>
  );
}

function Ficha({ p, hoy }: { p: FilaProducto; hoy: string }) {
  const vencido = p.hasta !== null && p.hasta < hoy;
  const sinPrecio = p.efectivo === null && p.transferencia === null;
  return (
    <details className="caja producto">
      <summary>
        <strong>{p.nombre}</strong>
        {p.lote && <span className="tenue">Las {p.lote}</span>}
        <span>{sinPrecio ? <em>Falta el precio</em> : <>{p.efectivo !== null && `${pesos(p.efectivo)} efectivo`}{p.efectivo !== null && p.transferencia !== null && " · "}{p.transferencia !== null && `${pesos(p.transferencia)} transferencia`}</>}</span>
        {!p.activo ? <em>No se ofrece</em> : vencido ? <em>Vencido</em> : p.hasta && <span className="tenue">Hasta el {dia(p.hasta)}</span>}
      </summary>
      <Formulario accion="guardarProducto" boton="Guardar"><Campos p={p} /></Formulario>
    </details>
  );
}

export default async function Productos() {
  await exigirUsuario();
  const productos = await todosLosProductos(base());
  const rubros = [...new Set(productos.map((p) => p.rubro))];
  const hoy = hoyEnArgentina();
  return (
    <>
      <div className="titulo"><div><h1>Productos</h1><p className="tenue">De acá saca la IA lo que ofrece y los precios.</p></div><div className="filtros"><a href="/api/exportar/productos">Descargar</a></div></div>
      <details className="caja producto"><summary><strong>Agregar producto</strong></summary><Formulario accion="guardarProducto" boton="Agregar"><Campos /></Formulario></details>
      <datalist id="rubros">{rubros.map((r) => <option key={r} value={r} />)}</datalist>
      <FiltrarLista
        placeholder="Buscar producto"
        grupos={rubros.map((rubro) => ({
          titulo: rubro,
          elementos: productos.filter((p) => p.rubro === rubro).map((p) => ({ clave: p.id, buscable: `${p.nombre} ${p.incluye ?? ""}`, vista: <Ficha p={p} hoy={hoy} /> })),
        }))}
      />
    </>
  );
}
