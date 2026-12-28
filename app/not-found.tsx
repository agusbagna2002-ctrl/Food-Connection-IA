import Link from "next/link";

export default function NoExiste() {
  return <main className="ingreso"><h1>No encontramos esta página</h1><p><Link href="/">Volver al inicio</Link></p></main>;
}
