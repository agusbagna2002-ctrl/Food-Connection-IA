import type { Metadata } from "next";
import Image from "next/image";
import { ArmarPedido } from "@/componentes/armar-pedido";
import { leerCatalogo } from "@/src/catalogo";
import { base } from "@/src/servicios";

export const metadata: Metadata = { title: "Armá tu pedido | Food Connection" };
export const dynamic = "force-dynamic";

export default async function Pedir() {
  return (
    <main className="publica cabecera">
      <Image src="/logo.png" alt="Food Connection" width={84} height={84} />
      <h1>Armá tu pedido</h1>
      <p>Elegí los productos y dejanos tus datos. Te contactamos para confirmar el pedido y coordinar el pago.</p>
      <ArmarPedido productos={await leerCatalogo(base())} />
    </main>
  );
}
