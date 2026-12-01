import Link from "next/link";
import { ArrowLeft, Hourglass } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatInZone } from "@/lib/forms/responses-query";
import { partialAnswerLines, partialEntryUrl, partialSourceLine, partialStatusLabel } from "@/lib/forms/partials-view";

/**
 * «Incompletas» (00541): las visitas que empezaron el formulario y no lo enviaron (y las que terminaron después, con
 * su respuesta). Solo lectura. Quien la ve lo decide la base (`can_see_form_partial`): un Member, solo las de
 * contactos que ve.
 */

export interface IncompleteRow {
  id: string;
  status: string;
  updatedAt: string;
  answeredCount: number;
  lastQuestion: string | null;
  answers: unknown;
  attribution: unknown;
  contactId: string | null;
  contactName: string | null;
  submissionId: string | null;
}

export function IncompleteList({ header, formId, rows, truncated, timeZone, loadError }: { header: React.ReactNode; formId: string; rows: IncompleteRow[]; truncated: boolean; timeZone: string; loadError: boolean }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      {header}
      <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Link href={`/dashboard/formularios/${formId}/respuestas`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Volver a las respuestas
          </Link>
          <span className="text-xs text-muted-foreground" aria-live="polite">
            {rows.length} {rows.length === 1 ? "incompleta" : "incompletas"}
            {truncated && " (las más recientes)"}
          </span>
        </div>
        <p className="mb-4 max-w-3xl text-sm text-muted-foreground">
          Lo que la gente fue completando sin enviar. «Sin terminar» quiere decir que pasó el tiempo configurado sin actividad; si dejó un dato para
          identificarla, ya tiene su contacto. Se borran solas a los 90 días.
        </p>

        {loadError ? (
          <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
            No pude cargar las incompletas. Recargá la página.
          </p>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            <Hourglass className="h-6 w-6" aria-hidden />
            Todavía no hay respuestas sin enviar.
          </div>
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => {
              const lines = partialAnswerLines(row.answers);
              const source = partialSourceLine(row.attribution);
              const entryUrl = partialEntryUrl(row.attribution);
              return (
                <li key={row.id} className="rounded-lg border border-border p-3 sm:p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 font-medium",
                        row.status === "abandoned" && "bg-amber-500/15 text-amber-800 dark:text-amber-200",
                        row.status === "in_progress" && "bg-sky-500/15 text-sky-800 dark:text-sky-200",
                        row.status === "completed" && "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
                      )}
                    >
                      {partialStatusLabel(row.status)}
                    </span>
                    <span className="text-muted-foreground">Última actividad: {formatInZone(row.updatedAt, timeZone)}</span>
                    <span className="text-muted-foreground">
                      {row.answeredCount} {row.answeredCount === 1 ? "respuesta" : "respuestas"}
                      {row.lastQuestion && ` · llegó hasta «${row.lastQuestion}»`}
                    </span>
                    {row.contactId && (
                      <Link href={`/dashboard/contacts/${row.contactId}`} className="font-medium text-primary-ink hover:underline">
                        {row.contactName ?? "Ver contacto"}
                      </Link>
                    )}
                    {row.submissionId && (
                      <Link href={`/dashboard/formularios/${formId}/respuestas/${row.submissionId}`} className="text-primary-ink hover:underline">
                        Ver la respuesta enviada
                      </Link>
                    )}
                  </div>
                  {lines.length > 0 && (
                    <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[minmax(0,14rem)_1fr]">
                      {lines.map((line) => (
                        <div key={line.key} className="contents">
                          <dt className="truncate text-muted-foreground">{line.label}</dt>
                          <dd className="min-w-0 break-words">{line.text}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {(source || entryUrl) && (
                    <p className="mt-2 break-all text-xs text-muted-foreground">
                      {source && <span>Vino de: {source}</span>}
                      {source && entryUrl && " · "}
                      {entryUrl && <span>{entryUrl}</span>}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
