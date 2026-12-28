export default function Cargando() {
  return (
    <div className="pantalla" aria-label="Cargando Clientes" role="status">
      <div className="titulo"><h1>Clientes</h1></div>
      <div className="herramientas esqueleto"><i /></div>
      <div className="esqueleto">{Array.from({ length: 8 }, (_, i) => <i key={i} className="renglon" />)}</div>
    </div>
  );
}
