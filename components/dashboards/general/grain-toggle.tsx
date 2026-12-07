"use client";

import { GRAINS, type Grain } from "@/lib/dashboards/general/buckets";

/** Día / Semana / Mes, como pastillas. */
export function GrainToggle({ value, onChange }: { value: Grain; onChange: (g: Grain) => void }) {
  return (
    <div role="group" aria-label="Granularidad" className="flex shrink-0 gap-0.5 rounded-lg bg-muted p-[3px]">
      {GRAINS.map((g) => {
        const on = g.value === value;
        return (
          <button
            key={g.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(g.value)}
            className={`h-8 rounded-md px-3 text-[0.78125rem] font-medium ${on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
          >
            {g.label}
          </button>
        );
      })}
    </div>
  );
}
