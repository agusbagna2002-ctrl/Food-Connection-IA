export default function Cargando() {
  return <div className="esqueleto" aria-label="Cargando Ajustes" role="status">{Array.from({ length: 8 }, (_, i) => <i key={i} className="renglon" />)}</div>;
}
