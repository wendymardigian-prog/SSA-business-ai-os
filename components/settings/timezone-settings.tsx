"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Clock } from "lucide-react";
import { updateWorkspaceTimezone } from "@/lib/actions/workspace";
import { TimezoneSelect } from "@/components/ui/timezone-select";

/**
 * Zona horaria del negocio (F3): la de las reglas que no dependen de quien mira
 * (horario del agente, topes de gasto, lo que se programa). Los dashboards cortan
 * los días con la zona de quien mira (`resolveViewerTimezone`); esta es solo su
 * respaldo. El guardado valida en el servidor: una zona inválida se rechaza.
 */
export function TimezoneSettings({ timezone }: { timezone: string }) {
  const router = useRouter();
  const [value, setValue] = useState(timezone);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  function change(next: string) {
    setValue(next);
    setSaved(false);
    start(async () => {
      const result = await updateWorkspaceTimezone(next);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setSaved(true);
      router.refresh();
      setTimeout(() => setSaved(false), 3000);
    });
  }

  return (
    <section>
      <div className="flex items-center gap-2">
        <Clock className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">Zona horaria</h2>
        {pending && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        La hora del negocio: la usan el horario del agente, los topes de gasto y lo que se programa. Cada persona ve las fechas y los dashboards en su propia zona (menú de perfil).
      </p>
      <div className="mt-3">
        <label htmlFor="timezone-select" className="sr-only">
          Zona horaria del workspace
        </label>
        <TimezoneSelect
          id="timezone-select"
          value={value}
          disabled={pending}
          onChange={change}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
        />
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        {saved && <p className="mt-2 text-xs text-emerald-600">Guardado.</p>}
      </div>
    </section>
  );
}
