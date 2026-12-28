import { ProbarConi } from "@/componentes/probar-coni";
import { negocioDePrueba } from "@/src/prueba";
import { exigirPagina } from "@/src/sesion";

export const maxDuration = 120; // lo que puede tardar Claude, con su reintento

export default async function Coni() {
  await exigirPagina("ajustes");
  if (!process.env.ANTHROPIC_API_KEY) return <SinClave />;
  return <ProbarConi deEjemplo={negocioDePrueba().deEjemplo} />;
}

const SinClave = () => (
  <>
    <div className="titulo"><div><h2>Probar a Coni</h2><p className="tenue">El chat de prueba está listo. Para que Coni conteste falta la clave de Claude.</p></div></div>
    <ol className="pasos">
      <li>Entrá a la <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">consola de Claude</a>, con la cuenta de Food Connection o creá una. Cargale crédito (el mínimo es USD 5) y generá una clave.</li>
      <li>En Vercel, abrí el proyecto y andá a Settings, Environment Variables. Agregá una con el nombre <code>ANTHROPIC_API_KEY</code> y la clave como valor.</li>
      <li>En Vercel, andá a Deployments, abrí el menú del último y elegí Redeploy.</li>
      <li>Volvé a esta página.</li>
    </ol>
    <p className="tenue">La clave se pega solo en Vercel. No la mandes por chat ni la guardes en el código.</p>
  </>
);
