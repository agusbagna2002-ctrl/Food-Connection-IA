export default function Cargando() {
  return (
    <div className="pantalla pedidos" aria-label="Cargando pedidos" role="status">
      <div className="titulo"><h1>Pedidos</h1></div>
      <div className="herramientas esqueleto"><i /></div>
      <div className="tablero">
        {[3, 2, 1, 3, 2, 1].map((n, i) => <section key={i} className="esqueleto">{Array.from({ length: n }, (_, j) => <i key={j} className="tarjeta" />)}</section>)}
      </div>
    </div>
  );
}
