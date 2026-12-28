import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArmarPedido } from "@/componentes/armar-pedido";
import { leerCatalogo } from "@/src/catalogo";
import { base } from "@/src/servicios";

export const metadata: Metadata = { title: "Armá tu pedido | Food Connection" };
export const dynamic = "force-dynamic";

export default async function Pedir() {
  if (process.env.PAGINA_PEDIDOS !== "si") notFound(); // los clientes piden desde el catálogo
  return (
    <>
      <header className="portada">
        <Image src="/logo-blanco.png" alt="Food Connection" width={90} height={120} priority />
        <h1>Armá tu pedido</h1>
        <p>Elegí los productos y dejanos tus datos. Te contactamos para confirmar el pedido y coordinar el pago.</p>
      </header>
      <main className="publica"><ArmarPedido productos={await leerCatalogo(base())} /></main>
      <footer className="pie">
        <p className="lema">Nuestra comida conecta personas, momentos y experiencias únicas.</p>
        <p>Chacabuco 987, San Telmo, Buenos Aires · <a href="https://www.foodconnection.com.ar/">foodconnection.com.ar</a></p>
      </footer>
    </>
  );
}
