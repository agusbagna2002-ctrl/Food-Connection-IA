"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { SIN_PERMISO } from "@/src/permisos";
import { FichaCliente } from "./ficha-cliente";
import { FichaPedido } from "./ficha-pedido";
import { FichaProducto, NuevoProducto } from "./ficha-producto";
import { FichaPropiedad, NuevaPropiedad } from "./ficha-propiedad";
import { ListaPedidos } from "./lista-pedidos";
import { NuevaPersona } from "./nueva-persona";
import { NuevoCliente } from "./nuevo-cliente";
import { NuevoPedido } from "./nuevo-pedido";
import { usePanel } from "./panel";

const SALIDA = 200; // lo mismo que la animación
const CLAVES = ["pedido", "cliente", "producto", "propiedad", "nuevo", "lista"];

/** Pide un dato y lo vuelve a pedir con cada cambio, sin dejar de mostrar el anterior. */
export function useTraer<T>(url: string): { datos?: T; falta?: "no-existe" | "fallo" } {
  const { version } = usePanel();
  const [r, setR] = useState<{ url: string; datos?: T; falta?: "no-existe" | "fallo" }>();
  useEffect(() => {
    const corte = new AbortController();
    fetch(url, { signal: corte.signal }).then(async (x) => {
      if (x.redirected) return window.location.assign("/ingresar"); // se venció la sesión
      if (x.status === 404) {
        await new Promise((r) => setTimeout(r, SALIDA)); // recién eliminado: el panel ya se está cerrando
        return corte.signal.aborted ? undefined : setR({ url, falta: "no-existe" });
      }
      if (!x.ok) throw new Error(String(x.status));
      const datos = (await x.json()) as T;
      setR({ url, datos });
    }).catch(() => { if (!corte.signal.aborted) setR((antes) => (antes?.url === url && antes.datos ? antes : { url, falta: "fallo" })); });
    return () => corte.abort();
  }, [url, version]);
  return r?.url === url ? r : {};
}

export function Espera({ falta }: { falta?: "no-existe" | "fallo" }) {
  return falta
    ? <Falla no={falta === "no-existe"} />
    : <div className="esqueleto" aria-label="Cargando"><i /><i /><i /></div>;
}

function Falla({ no }: { no: boolean }) {
  const { reintentar } = usePanel();
  return (
    <div className="nada" role="alert">
      <p>{no ? "Ya no existe. Puede que alguien lo haya eliminado." : "No se pudo cargar."}</p>
      {!no && <button className="secundario" onClick={reintentar}>Probar de nuevo</button>}
    </div>
  );
}

export function PanelLateral() {
  const actual = useSearchParams();
  const abierto = CLAVES.some((c) => actual.has(c));
  // Al cerrar se sigue mostrando lo último mientras sale.
  const [ultimo, setUltimo] = useState(abierto ? actual : undefined);
  if (abierto && ultimo !== actual) setUltimo(actual);
  useEffect(() => {
    if (abierto || !ultimo) return;
    const t = setTimeout(() => setUltimo(undefined), SALIDA);
    return () => clearTimeout(t);
  }, [abierto, ultimo]);
  const q = abierto ? actual : ultimo;
  return q ? <Lateral q={q} sale={!abierto} /> : null;
}

function Lateral({ q, sale }: { q: Pick<URLSearchParams, "get">; sale: boolean }) {
  const { abrir, cerrar, puede } = usePanel();
  const marco = useRef<HTMLElement>(null);
  const [pedido, cliente, producto, propiedad, nuevo, lista] = CLAVES.map((c) => q.get(c));
  const clave = pedido ? `p${pedido}` : cliente ? `c${cliente}` : producto ? `r${producto}` : propiedad ? `d${propiedad}` : nuevo ? `n${nuevo}` : lista ? `l${lista}` : "";

  useEffect(() => {
    if (sale) return;
    const antes = document.activeElement as HTMLElement | null;
    if (!marco.current?.contains(antes)) marco.current?.focus({ preventScroll: true });
    marco.current?.scrollTo(0, 0);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")) cerrar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [clave, cerrar, sale]);

  let contenido: ReactNode;
  if (pedido) contenido = (
    <>
      {lista && <button className="enlace volver" onClick={() => abrir({ lista })}>Volver a la lista</button>}
      <FichaPedido key={clave} id={pedido} />
    </>
  );
  else if (cliente) contenido = <FichaCliente key={clave} id={cliente} />;
  else if (producto) contenido = <FichaProducto key={clave} id={producto} />;
  else if (propiedad) contenido = <FichaPropiedad key={clave} id={propiedad} de={q.get("de")} />;
  else if (lista && !nuevo) contenido = <ListaPedidos key={clave} clave={lista} />;
  else if (nuevo && !puede("cargar")) contenido = <p className="nada">{SIN_PERMISO.cargar}</p>;
  else if (nuevo === "propiedad") contenido = <NuevaPropiedad key={clave} para={q.get("para")} />;
  else if (nuevo === "producto") contenido = <NuevoProducto key={clave} rubro={q.get("rubro")} />;
  else if (nuevo === "persona") contenido = <NuevaPersona key={clave} />;
  else if (nuevo === "cliente") contenido = <NuevoCliente key={clave} asociar={q.get("asociar")} luego={q.get("luego")} />;
  else contenido = <NuevoPedido key={clave + q.get("para")} para={q.get("para")} />;
  return (
    <aside ref={marco} className={`lateral${sale ? " sale" : ""}`} inert={sale} tabIndex={-1} aria-label={lista && !pedido ? "Lista de pedidos" : pedido || nuevo === "pedido" ? "Pedido" : producto || nuevo === "producto" ? "Producto" : nuevo === "persona" ? "Equipo" : propiedad || nuevo === "propiedad" ? "Propiedad" : "Cliente"}>
      <button className="cruz cerrar" aria-label="Cerrar panel" onClick={cerrar}>×</button>
      {contenido}
    </aside>
  );
}
