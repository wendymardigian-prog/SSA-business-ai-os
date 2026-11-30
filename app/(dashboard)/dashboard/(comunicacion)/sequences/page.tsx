import Link from "next/link";
import { ListOrdered } from "lucide-react";
import { getWorkspace } from "@/lib/workspace";
import { getPermissionContext, requirePermission } from "@/lib/auth/guards";
import { CreateSequenceButton } from "@/components/sequences/create-sequence-button";
import { sequenceStatusStyle, stepCountLabel } from "@/lib/sequences/labels";
import { formatDateTime } from "@/components/contacts/ui";
import { listOpenCollisions } from "@/lib/sequences/collisions";
import { AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Tip } from "@/components/ui/tooltip";
import { SectionTabs } from "@/components/comunicacion/section-tabs";
import { SectionHeaderSearch } from "@/components/comunicacion/section-search";
import { NoSearchResults } from "@/components/comunicacion/no-search-results";
import { matchesSearch } from "@/lib/comunicacion/search";
import { firstParam, sanitizeSearch, type SearchParams } from "@/lib/url-params";
import { resolveViewerTimezone } from "@/lib/user-timezone";

export default async function SequencesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // Equipo y roles (F22): la pagina pide su permiso.
  await requirePermission("sequences.view");
  const { workspace, supabase } = await getWorkspace();
  const viewerTimezone = await resolveViewerTimezone(workspace.timezone);
  // Bloque I (I4): el buscador de la barra filtra por nombre la lista, que se
  // carga entera (no pagina).
  const query = sanitizeSearch(firstParam((await searchParams).q));
  const canEdit = (await getPermissionContext()).can("sequences.edit");

  const { data: sequences, error } = await supabase
    .from("sequences")
    .select("id, name, description, status, steps, updated_at")
    .eq("workspace_id", workspace.id)
    .order("updated_at", { ascending: false });

  if (error) console.error("[sequences] listado fallido:", error.message);

  const sequenceIds = (sequences ?? []).map((s) => s.id);
  const enrolled: Record<string, number> = {};
  const collisions: Record<string, number> = {};

  if (sequenceIds.length > 0) {
    const [{ data: counts }, open] = await Promise.all([
      supabase
        .from("sequence_enrollments")
        .select("sequence_id")
        .in("sequence_id", sequenceIds)
        .eq("status", "active"),
      // El aviso de colision (F13). El centro de notificaciones del Bloque 3
      // va a leer estas mismas filas.
      listOpenCollisions(supabase, { workspaceId: workspace.id }),
    ]);

    for (const row of counts ?? []) {
      enrolled[row.sequence_id] = (enrolled[row.sequence_id] ?? 0) + 1;
    }
    for (const row of open) {
      collisions[row.sequenceId] = (collisions[row.sequenceId] ?? 0) + 1;
    }
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        route="/dashboard/sequences"
        left={<SectionTabs />}
        filters={<SectionHeaderSearch value={query} placeholder="Buscar una secuencia" label="Buscar secuencias" />}
        right={canEdit ? <CreateSequenceButton /> : null}
      />

      <div className="flex-1 overflow-auto px-4 py-6 md:px-8">
        {!sequences || sequences.length === 0 ? (
          <div className="mt-12 rounded-xl border border-dashed border-border p-12 text-center">
            <ListOrdered className="mx-auto h-10 w-10 text-muted-foreground" />
            <h2 className="mt-4 text-lg font-semibold">Todavía no hay secuencias</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              {canEdit
                ? "Una secuencia es un seguimiento que se manda solo: un mensaje, una espera, otro mensaje. Si el contacto responde, se frena."
                : "Cuando un Owner o Admin cree la primera, la vas a ver acá."}
            </p>
            {canEdit && (
              <div className="mt-4 flex justify-center">
                <CreateSequenceButton label="Crear la primera" />
              </div>
            )}
          </div>
        ) : !sequences.some((s) => matchesSearch(query, s.name)) ? (
          <NoSearchResults query={query} none="Ninguna secuencia" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5">
            {sequences.filter((s) => matchesSearch(query, s.name)).map((sequence) => {
              const status = sequenceStatusStyle(sequence.status);
              const stepCount = Array.isArray(sequence.steps) ? sequence.steps.length : 0;
              const active = enrolled[sequence.id] ?? 0;
              const colliding = collisions[sequence.id] ?? 0;

              return (
                <Link
                  key={sequence.id}
                  href={`/dashboard/sequences/${sequence.id}`}
                  className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary-edge/50"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <ListOrdered className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-medium transition-colors group-hover:text-primary-ink">
                          {sequence.name}
                        </h3>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium ${status.classes}`}
                        >
                          {status.label}
                        </span>
                        {colliding > 0 && (
                          <Tip
                            asChild
                            content={`${colliding} ${colliding === 1 ? "contacto está" : "contactos están"} también en otra secuencia por el mismo canal`}
                          >
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
                              <AlertTriangle className="h-3 w-3" />
                              {colliding}
                            </span>
                          </Tip>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {stepCountLabel(stepCount)}
                        {active > 0 && <span className="ml-2">{active} en curso</span>}
                      </p>
                    </div>
                  </div>

                  {sequence.description && (
                    <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">
                      {sequence.description}
                    </p>
                  )}

                  <p className="mt-4 text-xs text-muted-foreground">
                    Editada el {formatDateTime(sequence.updated_at, viewerTimezone)}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
