"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Objeto } from "@/src/cambios";
import type { Definiciones } from "@/src/propiedades-base";
import { textosDe } from "@/src/sistema";

const Contexto = createContext<Definiciones | null>(null);

/** Las propiedades de cada objeto, con lo que cambió un administrador. Vienen con la página y se renuevan con ella. */
export const ProveedorDefiniciones = ({ definiciones, children }: { definiciones: Definiciones; children: ReactNode }) => <Contexto value={definiciones}>{children}</Contexto>;

export const useDefiniciones = (objeto: Objeto) => useContext(Contexto)![objeto];
/** Cómo se llama cada dato y cada opción. */
export function useTextos(objeto: Objeto) {
  const { sistema } = useDefiniciones(objeto);
  return useMemo(() => textosDe(sistema), [sistema]);
}
