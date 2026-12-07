"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { inputClass } from "@/components/agents/fields";
import { cn } from "@/lib/utils";
import { listEndTestResponses, loadEndTestSubmission } from "@/lib/actions/forms/end-paths";
import type { EndTestResponse } from "@/lib/forms/end-editor-types";
import type { FormField } from "@/lib/forms/fields";
import { FALLBACK_ID, type SuccessConfig } from "@/lib/forms/success";
import { endResolver, knownPaths, resolveEnd, type ResolvedEnd } from "@/lib/forms/success-paths";
import { answerToText } from "@/lib/forms/responses";
import { answerPath } from "@/lib/forms/automation/variable-schema";
import { sampleAnswers } from "@/lib/forms/end-editor";
import type { EndEventsState } from "./use-end-events";

type Branches = Extract<SuccessConfig, { mode: "branches" }>;

/**
 * «Probar caminos»: con respuestas de ejemplo o con una ya recibida, dice qué camino toma. SOLO LECTURA: la
 * cuenta la hace el navegador con `resolveEnd` (la misma función del envío) sobre lo que está en pantalla.
 */
export function TestBranchesDialog({
  open,
  onClose,
  formId,
  success,
  fields,
  hasScore,
  events,
}: {
  open: boolean;
  onClose: () => void;
  formId: string;
  success: Branches;
  fields: FormField[];
  hasScore?: boolean;
  events: EndEventsState;
}) {
  const [tab, setTab] = useState<"sample" | "received">("sample");
  const used = useMemo(() => {
    const paths = new Set(success.branches.flatMap((b) => b.conditions.conditions.map((c) => c.field)));
    return fields.filter((f) => paths.has(answerPath(f.key)));
  }, [success, fields]);
  const [sample, setSample] = useState<Record<string, string>>(() => sampleAnswers(fields));
  const [responses, setResponses] = useState<EndTestResponse[] | null>(null);
  const [picked, setPicked] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResolvedEnd | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || tab !== "received" || responses) return;
    listEndTestResponses({ formId })
      .then((r) => (r.ok ? setResponses(r.responses) : setError(r.error)))
      .catch(() => setError("No pude cargar las respuestas."));
  }, [open, tab, responses, formId]);

  if (!open) return null;

  const known = knownPaths(fields, { hasScore });
  const infos = events.infos ?? new Map();

  function runSample() {
    const answers = Object.fromEntries(
      fields.map((f) => [f.key, { value: f.type === "multi_select" ? (sample[f.key] ? sample[f.key].split(",").map((s) => s.trim()).filter(Boolean) : []) : sample[f.key] }]),
    );
    setResult(
      resolveEnd({
        success,
        resolve: endResolver({ fields, answers, contactIsNew: true, attribution: {} }),
        ctx: { formName: "Formulario", answers: sample, number: 1043 },
        events: infos,
        known,
      }),
    );
  }

  async function runReceived() {
    if (!picked) return;
    setBusy(true);
    setError(null);
    try {
      const r = await loadEndTestSubmission({ formId, submissionId: picked });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      const s = r.submission;
      const texts = Object.fromEntries(Object.entries(s.answers).map(([k, a]) => [k, answerToText(a?.value)]));
      setResult(
        resolveEnd({
          success,
          resolve: endResolver({ fields, answers: s.answers, score: s.score, attribution: s.attribution, contactIsNew: s.contactIsNew }),
          ctx: { formName: "Formulario", answers: texts, number: s.number, score: s.score, attribution: s.attribution, contact: s.contact },
          events: infos,
          known,
        }),
      );
    } catch {
      setError("No pude leer esa respuesta.");
    } finally {
      setBusy(false);
    }
  }

  const index = result?.index ?? -1;
  const branch = index >= 0 ? success.branches[index] : null;
  const skipped = (result?.evaluated ?? []).filter((e) => e.skipped).map((e) => success.branches.findIndex((b) => b.id === e.id) + 1);
  const broken = result?.outcome.broken?.length ? result.outcome.broken : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="test-branches-title">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-border bg-card shadow-lg">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h3 id="test-branches-title" className="text-sm font-semibold">
            Probar caminos
          </h3>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="rounded p-1 text-muted-foreground hover:bg-accent">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div role="tablist" className="inline-flex rounded-lg bg-muted p-0.5">
            {(["sample", "received"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => {
                  setTab(t);
                  setResult(null);
                }}
                className={cn("rounded-md px-3 py-1.5 text-xs font-medium", tab === t ? "bg-background shadow-sm" : "text-muted-foreground")}
              >
                {t === "sample" ? "Con respuestas de ejemplo" : "Con una respuesta recibida"}
              </button>
            ))}
          </div>

          {tab === "sample" ? (
            <div className="space-y-3">
              {used.length === 0 && <p className="text-xs text-muted-foreground">Ningún camino usa todavía una pregunta.</p>}
              {used.map((f) => (
                <label key={f.key} className="block text-xs">
                  <span className="mb-1 block font-semibold">{f.label || f.key}</span>
                  {f.type === "single_select" ? (
                    <select className={inputClass} value={sample[f.key] ?? ""} onChange={(e) => setSample({ ...sample, [f.key]: e.target.value })}>
                      <option value="">Sin responder</option>
                      {(f.options ?? []).map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input className={inputClass} value={sample[f.key] ?? ""} onChange={(e) => setSample({ ...sample, [f.key]: e.target.value })} placeholder={f.type === "multi_select" ? "Opciones separadas por comas" : undefined} />
                  )}
                </label>
              ))}
              <button type="button" onClick={runSample} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90">
                Probar
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <select aria-label="Respuesta recibida" className={inputClass} value={picked} onChange={(e) => setPicked(e.target.value)} disabled={!responses}>
                <option value="">{responses ? (responses.length ? "Elegí una respuesta" : "Todavía no hay respuestas") : "Cargando respuestas…"}</option>
                {(responses ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
              <button type="button" onClick={runReceived} disabled={!picked || busy} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50">
                {busy ? "Probando…" : "Probar"}
              </button>
            </div>
          )}

          {error && <p className="text-xs text-red-700 dark:text-red-300">{error}</p>}

          {result && (
            <div role="status" className="space-y-1.5 rounded-lg border border-border bg-muted/40 p-3 text-sm">
              <p className="font-semibold">
                {branch ? `Toma el camino ${index + 1}${branch.name.trim() ? ` · ${branch.name.trim()}` : ""}` : "Va a «Si no se cumple ninguno»"}
              </p>
              {broken && <p className="text-xs text-red-700 dark:text-red-300">Destino roto: {broken[0].id === FALLBACK_ID ? "el final por defecto" : "ese camino"} lleva a un evento apagado o borrado; se ve el mensaje de siempre.</p>}
              {result.rendered.mode === "redirect" ? (
                <p className="break-all font-mono text-xs">{result.rendered.url}</p>
              ) : (
                <p className="text-xs text-muted-foreground">Mensaje: «{result.rendered.title || result.rendered.body}»</p>
              )}
              {skipped.length > 0 && <p className="text-xs text-muted-foreground">Se saltaron por estar incompletos: {skipped.map((n) => `camino ${n}`).join(", ")}.</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
