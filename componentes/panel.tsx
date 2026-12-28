"use client";

import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { deshacer, moverConsulta, type Respuesta } from "@/app/acciones";
import { ESTADOS, type Estado } from "@/src/estados";
import { puede, type Permiso, type Rol } from "@/src/permisos";

type Destino = { lista?: string; pedido?: string; cliente?: string; producto?: string; rubro?: string; propiedad?: string; de?: string; nuevo?: "pedido" | "cliente" | "producto" | "persona" | "propiedad"; para?: string; asociar?: string; luego?: "pedido" };
type Pregunta = { titulo: string; texto: string; boton: string; /** Corre con el diálogo abierto: se cierra recién cuando el servidor confirmó. */ accion(elegido: string): Promise<boolean>;
  /** Algo que hay que elegir antes de aceptar. */ elegir?: { etiqueta: string; opciones: Record<string, string> };
};
type Aviso = { texto: string; error?: boolean; deshacer?: () => void };
type Panel = {
  /** Abre algo en el panel lateral, sin salir de la página. */
  abrir(d: Destino): void;
  cerrar(): void;
  /** Para mostrar solo lo que esta persona puede hacer. El control de verdad está en el servidor. */
  puede(permiso: Permiso): boolean;
  avisar(a: Aviso): void;
  preguntar(p: Pregunta): void;
  /** Corre una acción del servidor. Si falla avisa y devuelve undefined. */
  hacer<T>(accion: () => Promise<Respuesta<T>>): Promise<T | undefined>;
  /** Mueve un pedido de etapa. `envolver` deja mostrar el cambio antes de que responda el servidor. */
  mover(id: string, de: Estado, a: Estado, envolver?: (guardar: () => Promise<void>) => void): Promise<void>;
  /** Sube con cada cambio: sirve para volver a pedir lo que se está mostrando. */
  version: number;
  reintentar(): void;
};

const Contexto = createContext<Panel | null>(null);
export const usePanel = () => useContext(Contexto)!;

const CLAVES = ["pedido", "cliente", "nuevo", "para", "asociar", "luego", "producto", "rubro", "propiedad", "lista"];
const VENDIDO: Estado[] = ["confirmada", "entregada"];

export function rutaDe(d: Destino, actual = ""): string {
  const q = new URLSearchParams(actual);
  for (const c of CLAVES) q.delete(c);
  for (const [c, v] of Object.entries(d)) if (v) q.set(c, v);
  return `?${q}`;
}

export function ProveedorPanel({ rol, children }: { rol: Rol; children: ReactNode }) {
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const [aviso, setAviso] = useState<Aviso>();
  const [pregunta, setPregunta] = useState<Pregunta>();
  const [elegido, setElegido] = useState("");
  const [esperando, setEsperando] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(undefined), aviso.deshacer ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [aviso]);
  useEffect(() => { setElegido(""); if (pregunta) dialogo.current?.showModal(); }, [pregunta]);

  // Lo que entra por WhatsApp o por la web aparece solo.
  useEffect(() => {
    let ultima = Date.now();
    const refrescar = () => {
      if (document.visibilityState !== "visible" || Date.now() - ultima < 10_000) return;
      ultima = Date.now();
      startTransition(() => router.refresh());
      setVersion((v) => v + 1);
    };
    const reloj = setInterval(refrescar, 60_000);
    document.addEventListener("visibilitychange", refrescar);
    return () => { clearInterval(reloj); document.removeEventListener("visibilitychange", refrescar); };
  }, [router]);

  const cerrarPregunta = () => { dialogo.current?.close(); setPregunta(undefined); };
  async function aceptar() {
    setEsperando(true);
    const listo = await pregunta!.accion(elegido);
    setEsperando(false);
    if (listo) cerrarPregunta();
  }

  const abrir = useCallback((d: Destino) => window.history.pushState(null, "", rutaDe(d, window.location.search)), []);
  const panel = useMemo(() => {
    const hacer = async <T,>(accion: () => Promise<Respuesta<T>>): Promise<T | undefined> => {
      try {
        const r = await accion();
        if (r.error !== undefined) return void setAviso({ texto: r.error, error: true });
        setVersion((v) => v + 1);
        return r as T;
      } catch {
        setAviso({ texto: "No se pudo guardar. Revisá la conexión y probá de nuevo.", error: true });
      }
    };
    const mover: Panel["mover"] = async (id, de, a, envolver = (guardar) => void guardar()) => {
      if (de === a) return;
      const guardar = async () => {
        const r = await hacer(() => moverConsulta(id, a));
        const movimiento = r?.movimiento;
        if (movimiento) setAviso({
          texto: `Pasó a ${ESTADOS[a]}.`,
          deshacer: () => startTransition(async () => { setAviso(undefined); await hacer(() => deshacer(movimiento)); }),
        });
        return r !== undefined;
      };
      // Lo que toca un pago no se adelanta en pantalla: espera al servidor.
      if (VENDIDO.includes(a) && !VENDIDO.includes(de)) {
        setPregunta({
          titulo: "¿El pago ya está acreditado?", boton: "Sí, el pago entró", accion: guardar,
          texto: "Seguí solo si lo viste en la cuenta. Un comprobante no alcanza. Queda registrado a tu nombre.",
        });
      } else if (VENDIDO.includes(de) && !VENDIDO.includes(a)) await guardar();
      else envolver(async () => void (await guardar()));
    };
    return { abrir, puede: (permiso: Permiso) => puede(rol, permiso), cerrar: () => abrir({}), avisar: setAviso, preguntar: setPregunta, hacer, mover, reintentar: () => setVersion((v) => v + 1) };
  }, [abrir, rol]);

  return (
    <Contexto value={useMemo(() => ({ ...panel, version }), [panel, version])}>
      {children}
      <dialog ref={dialogo} className="pregunta" onCancel={(e) => { e.preventDefault(); if (!esperando) cerrarPregunta(); }}>
        {pregunta && (
          <>
            <h2>{pregunta.titulo}</h2>
            <p>{pregunta.texto}</p>
            {pregunta.elegir && (
              <label>{pregunta.elegir.etiqueta}
                <select value={elegido} disabled={esperando} onChange={(e) => setElegido(e.target.value)}>
                  <option value="" disabled>Elegir</option>
                  {Object.entries(pregunta.elegir.opciones).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                </select>
              </label>
            )}
            <div className="botones">
              <button className="secundario" autoFocus disabled={esperando} onClick={cerrarPregunta}>Cancelar</button>
              <button disabled={esperando || Boolean(pregunta.elegir && !elegido)} aria-busy={esperando} onClick={() => void aceptar()}>{pregunta.boton}</button>
            </div>
          </>
        )}
      </dialog>
      <div className="tostada" role={aviso?.error ? "alert" : "status"}>
        {aviso && (
          <p className={aviso.error ? "error" : undefined}>
            {aviso.texto}
            {aviso.deshacer && <button className="enlace" onClick={aviso.deshacer}>Deshacer</button>}
            <button className="cruz" aria-label="Cerrar aviso" onClick={() => setAviso(undefined)}>×</button>
          </p>
        )}
      </div>
    </Contexto>
  );
}
