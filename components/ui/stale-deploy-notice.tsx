"use client";

import { RefreshCw } from "lucide-react";
import { STALE_DEPLOY_MESSAGE } from "@/lib/ui/stale-deploy";

/** El aviso de «el sistema se actualizo» con el boton para recargar. Lo usa `ActionError`. */
export function StaleDeployNotice() {
  return (
    <div
      role="alert"
      className="mt-2 flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300"
    >
      <span className="min-w-0 flex-1">{STALE_DEPLOY_MESSAGE}</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-amber-500/50 bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        Recargar
      </button>
    </div>
  );
}
