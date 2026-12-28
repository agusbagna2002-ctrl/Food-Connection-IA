"use client";

import { startTransition } from "react";
import { useRouter } from "next/navigation";

export default function Falla({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div className="nada" role="alert">
      <p>No se pudo cargar esta pantalla. Lo que ya estaba guardado no se pierde.</p>
      <button onClick={() => startTransition(() => { router.refresh(); reset(); })}>Probar de nuevo</button>
    </div>
  );
}
