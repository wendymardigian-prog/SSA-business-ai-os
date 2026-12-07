"use client";

import { useEffect, useState } from "react";

/** «Actualizado hace 2 min»: cuándo se leyeron los números. */
export function UpdatedAt({ at }: { at: string }) {
  // Arranca en la hora de la lectura (igual en el servidor y en el navegador) y se corre cada 30 s.
  const [now, setNow] = useState(() => new Date(at).getTime());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const mins = Math.max(0, Math.floor((now - new Date(at).getTime()) / 60_000));
  return <span className="hidden whitespace-nowrap text-xs text-muted-foreground sm:inline">{mins < 1 ? "Actualizado recién" : `Actualizado hace ${mins} min`}</span>;
}
