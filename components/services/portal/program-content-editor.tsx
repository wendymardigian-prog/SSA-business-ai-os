"use client";
// @plantilla-quitar(servicios)

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronRight, ClipboardCheck, File, FileText, ListChecks, MessageSquare, Pencil, PlayCircle, Plus, type LucideIcon } from "lucide-react";
import { copyProgramItemToProduct, createProgramItem, reorderProgramItems, saveLessonTranscript, setProgramItemStatus, updateProgramItem, uploadProgramFile, type ProgramUploadKind } from "@/lib/actions/program";
import { buildTree, inactiveDescendants, reorderTree, type ProgramRow, type TreeNode } from "@/lib/program/tree";
import { LESSON_TYPE_LABELS } from "@/lib/program/lesson";
import { transcriptFormat } from "@/lib/program/transcript";
import { transcriptBadge, type TranscriptInfo } from "@/lib/program/transcript-status";
import { fieldInput } from "@/components/content/dialog";
import { cn } from "@/lib/utils";
import { PortalFormEditor, type PortalFormInitial } from "./portal-form-editor";
import { useUrlIntent } from "@/components/ui/use-url-intent";
import { listFathomForLesson, pickFathomForLesson } from "@/lib/actions/live-sessions";
import { useViewerTimezone } from "@/components/dashboard-chrome";
import { parseTargetValue, staleTargetLabel, targetValueOf, unlockTargetOptions } from "@/lib/program/unlock-targets";
import type { PickerVariant } from "@/lib/services/service-picker";
import { Tip } from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";
import { isActivityType, lessonStatsView, moduleCountLabels, moduleSummary, studentsLabel, type ItemStats } from "@/lib/program/content-stats";
import { readOpenModules, setAllOpen, toggleOpen, writeOpenModules } from "@/lib/program/content-open";

export interface ContentRow extends ProgramRow {
  /** El formulario de una evaluación o actividad (bloque EV), si ya tiene uno. */
  portalForm?: PortalFormInitial | null;
  /** «Puntos al entregar / al aprobar» propios (F129); null = los del programa. */
  points?: PortalFormInitial["points"];
  /** F46: la grabación de Fathom de una clase de video («Elegir un Fathom»). */
  source_call_id?: string | null;
  /** El formulario de una evaluación o actividad (para contar sus entregas). */
  form_id?: string | null;
  description: string | null;
  required: boolean;
  comments_enabled: boolean;
  html_content: string | null;
  document_path: string | null;
  hasTranscript: boolean;
  /** El estado de la transcripción en Conocimiento (null si no tiene). */
  transcript?: TranscriptInfo | null;
}

/** El texto que ve el estudiante si no se escribe uno propio (lo arma la base, `program_unlock_plan`). */
function autoLockText(ruleType: string, display: string): string {
  if (display === "coming_soon" || (ruleType === "fixed_date" && !display)) return "Próximamente · con la fecha";
  if (ruleType === "fixed_date" || ruleType === "days_after_start") return "Se abre el DD/MM/AAAA";
  if (ruleType === "after_complete") return "Se abre cuando completes lo anterior";
  if (ruleType === "challenge_started") return "Se abre cuando empiece el Reto";
  return "Todavía no está disponible";
}

const LESSON_ICONS: Record<string, LucideIcon> = { video: PlayCircle, html: FileText, document: File, quiz: ListChecks, activity: ClipboardCheck };

const STATUS_LABEL = { active: "Activo", inactive: "Inactivo", archived: "Archivado" } as const;
const UNLOCK_LABEL: Record<string, string> = {
  open: "",
  fixed_date: "Se abre en una fecha",
  days_after_start: "Se abre N días después",
  after_complete: "Se abre al completar algo",
  challenge_started: "Se abre con el Reto",
  journey_item: "Lo abre un paso del camino",
  automation: "Lo abre una automatización",
};

/**
 * Portal › programa › Contenido (F45-F49, F102, F112): cada módulo es una tarjeta cerrada con sus contadores (clases y
 * actividades activas, submódulos, apagadas, por revisar, comentarios nuevos) que se abre con un clic; adentro, sus
 * clases y submódulos con lo que vieron, comentaron y entregaron (00556, `lib/program/content-stats.ts`). Cada fila se
 * prende o apaga con un interruptor (lo nuevo nace inactivo), se sube o se baja (botones y Alt+↑/↓), y abre su drawer
 * con el contenido, el desbloqueo y la transcripción.
 */
export function ProgramContentEditor({
  productId,
  rows,
  canManage,
  canActivate,
  commentCounts = {},
  stats = null,
  otherPrograms = [],
  journeyVariants = [],
}: {
  productId: string;
  rows: ContentRow[];
  canManage: boolean;
  canActivate: boolean;
  /** Comentarios sin contestar por clase (F111, «N comentarios nuevos»). */
  commentCounts?: Record<string, number>;
  /** Personas con acceso y los números de cada clase (00556); null = sin números. */
  stats?: ItemStats | null;
  /** F50: los otros programas del negocio, para «Copiar a otro programa». */
  otherPrograms?: Array<{ id: string; name: string }>;
  /** Los caminos de las variantes del producto, para «Se abre al completar algo» (un paso del camino). */
  journeyVariants?: PickerVariant[];
}) {
  const router = useRouter();
  const tree = useMemo(() => buildTree(rows), [rows]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ kind: "module" | "submodule" | "lesson"; parentId: string | null } | null>(null);
  const [title, setTitle] = useState("");
  const [lessonType, setLessonType] = useState("video");
  const [msg, setMsg] = useState<string | null>(null);
  // «+ Módulo» vive en la barra superior (Servicios A2): llega como `?nuevo=modulo`.
  useUrlIntent("nuevo", (v) => {
    if (v === "modulo" && canManage) setAdding({ kind: "module", parentId: null });
  });
  const [pending, start] = useTransition();
  // Los módulos abiertos, recordados en el navegador de cada persona (arranca cerrado hasta leerlos).
  const moduleIds = useMemo(() => tree.filter((n) => n.kind !== "lesson").map((n) => n.id), [tree]);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setOpen(readOpenModules(productId, moduleIds));
    // Solo al entrar al programa: después manda lo que la persona abre y cierra.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);
  const changeOpen = (next: Set<string>) => {
    setOpen(next);
    writeOpenModules(productId, next);
  };
  // «Abrir todos / Cerrar todos» viven en el ⋯ de la barra superior: llegan como `?modulos=abrir|cerrar`.
  useUrlIntent("modulos", (v) => {
    if (v === "abrir" || v === "cerrar") changeOpen(setAllOpen(moduleIds, v === "abrir"));
  });
  const reviewHref = `/dashboard/portal?tab=revisar&programa=${productId}`;

  const run = (fn: () => Promise<{ ok: boolean; error?: { message: string } }>) =>
    start(async () => {
      setMsg(null);
      const res = await fn();
      if (!res.ok) return setMsg(res.error?.message ?? "No se pudo hacer");
      router.refresh();
    });

  function move(node: TreeNode, delta: number) {
    const siblings = rows.filter((r) => r.parent_id === node.parent_id && r.status !== "archived");
    const sorted = siblings.slice().sort((a, b) => a.position - b.position);
    const ids = reorderTree(sorted, { id: node.id, to: sorted.findIndex((s) => s.id === node.id) + delta });
    run(() => reorderProgramItems(productId, node.parent_id, ids));
  }

  function toggle(node: TreeNode) {
    if (node.status === "active") return run(() => setProgramItemStatus(productId, node.id, "inactive"));
    const n = inactiveDescendants(node);
    const children = n > 0 && window.confirm(`¿Prender también sus ${n} clases inactivas?`);
    run(() => setProgramItemStatus(productId, node.id, "active", children));
  }

  function add() {
    if (!adding || !title.trim()) return;
    const a = adding;
    start(async () => {
      const res = await createProgramItem(productId, { kind: a.kind, parentId: a.parentId, lessonType, title });
      if (!res.ok) return setMsg(res.error.message);
      setAdding(null);
      setTitle("");
      router.refresh();
    });
  }

  const statsLine = studentsLabel(stats);
  const ordered = (parentId: string | null) => rows.filter((r) => r.parent_id === parentId && r.status !== "archived").sort((a, b) => a.position - b.position);
  const edges = (node: TreeNode) => {
    const ids = ordered(node.parent_id).map((r) => r.id);
    return { first: ids[0] === node.id, last: ids[ids.length - 1] === node.id };
  };
  const altMove = (n: TreeNode) => (e: React.KeyboardEvent) => {
    if (!canManage || !e.altKey) return;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      move(n, -1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      move(n, 1);
    }
  };

  /** El interruptor, Editar y ↑↓ de una fila o un módulo. Un clic acá nunca abre ni cierra la tarjeta. */
  const controls = (n: TreeNode, className?: string) => {
    const { first, last } = edges(n);
    const kindLabel = n.kind === "module" ? "el módulo" : n.kind === "submodule" ? "el submódulo" : "la clase";
    return (
      <div className={cn("flex shrink-0 items-center gap-1.5", className)} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        {canActivate ? (
          <Switch size="sm" checked={n.status === "active"} disabled={pending} onChange={() => toggle(n)} label={`${n.status === "active" ? "Apagar" : "Prender"} ${kindLabel} «${n.title}»`} />
        ) : (
          <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">{STATUS_LABEL[n.status]}</span>
        )}
        <button type="button" onClick={() => setEditing(n.id)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
          <Pencil className="h-3 w-3" aria-hidden />
          Editar
        </button>
        {canManage && (
          <>
            <button type="button" aria-label={`Subir ${kindLabel}`} onClick={() => move(n, -1)} disabled={pending || first} className="rounded-md p-1 hover:bg-accent disabled:opacity-30">
              <ArrowUp className="h-3.5 w-3.5" aria-hidden />
            </button>
            <button type="button" aria-label={`Bajar ${kindLabel}`} onClick={() => move(n, 1)} disabled={pending || last} className="rounded-md p-1 hover:bg-accent disabled:opacity-30">
              <ArrowDown className="h-3.5 w-3.5" aria-hidden />
            </button>
          </>
        )}
      </div>
    );
  };

  /** Los avisos que antes iban al lado del título (desbloqueo, transcripción, oculto por el módulo). */
  const notes = (n: TreeNode) => {
    const out: string[] = [];
    const unlock = UNLOCK_LABEL[(n.unlock_rule?.type as string) ?? "open"];
    if (unlock) out.push(unlock);
    if (n.kind === "module" && n.is_extra) out.push("Extra");
    if (n.hiddenByParent) out.push("Oculto porque el módulo está inactivo");
    if (n.kind === "lesson" && n.lesson_type === "video" && !byId.get(n.id)?.hasTranscript) out.push("Sin transcripción");
    if (n.kind === "lesson" && byId.get(n.id)?.transcript && byId.get(n.id)?.transcript?.status !== "ready") out.push("Transcripción sin indexar");
    return out;
  };

  const lessonRow = (n: TreeNode, indent: boolean) => {
    const view = lessonStatsView({ id: n.id, lesson_type: n.lesson_type, form_id: byId.get(n.id)?.form_id ?? null }, stats, commentCounts);
    const Icon = LESSON_ICONS[n.lesson_type ?? ""] ?? FileText;
    const extra = notes(n);
    return (
      <li key={n.id} onKeyDown={altMove(n)} className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 py-2 pr-3", indent ? "pl-10 md:pl-14" : "pl-4 md:pl-10", (n.status !== "active" || n.hiddenByParent) && "opacity-60")}>
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <button type="button" onClick={() => setEditing(n.id)} className="min-w-0 flex-1 text-left">
          <span className="block truncate text-sm text-foreground hover:underline">{n.title}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {isActivityType(n.lesson_type) ? (n.lesson_type === "quiz" ? "Evaluación" : "Actividad") : `Clase · ${LESSON_TYPE_LABELS[n.lesson_type ?? ""] ?? "Clase"}`}
            {extra.length ? ` · ${extra.join(" · ")}` : ""}
          </span>
        </button>
        {(view.parts.length > 0 || view.highlight) && (
          <span className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 pl-7 text-xs text-muted-foreground md:w-auto md:pl-0">
            {view.parts.map((p, i) => (
              <span key={i} className="inline-flex items-center gap-1 tabular-nums">
                {i === 1 && !isActivityType(n.lesson_type) && <MessageSquare className="h-3 w-3" aria-hidden />}
                {p}
              </span>
            ))}
            {view.highlight?.kind === "pending" && (
              <Link href={reviewHref} className="rounded-full bg-warn/15 px-2 py-0.5 font-medium text-foreground hover:underline">
                {view.highlight.label}
              </Link>
            )}
            {view.highlight?.kind === "comments" && (
              <Link href={`/dashboard/portal/${productId}?tab=comunidad&clase=${n.id}`} className="rounded-full bg-warn/15 px-2 py-0.5 font-medium text-foreground hover:underline">
                {view.highlight.label}
              </Link>
            )}
            {view.nonePending && <span className="rounded-full bg-muted px-2 py-0.5">0 por revisar</span>}
          </span>
        )}
        {controls(n)}
      </li>
    );
  };

  const addButtons = (n: TreeNode) =>
    canManage ? (
      <div className="flex flex-wrap gap-2 border-t border-border px-4 py-2 md:pl-10">
        <button type="button" onClick={() => setAdding({ kind: "lesson", parentId: n.id })} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
          <Plus className="h-3 w-3" aria-hidden /> Clase
        </button>
        {n.kind === "module" && (
          <button type="button" onClick={() => setAdding({ kind: "submodule", parentId: n.id })} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
            <Plus className="h-3 w-3" aria-hidden /> Submódulo
          </button>
        )}
      </div>
    ) : null;

  const moduleCard = (m: TreeNode) => {
    const isOpen = open.has(m.id);
    const summary = moduleSummary(m, stats, commentCounts);
    const bodyId = `modulo-${m.id}`;
    const extra = notes(m);
    return (
      <li key={m.id} className={cn("overflow-hidden rounded-xl border border-border bg-card", m.status !== "active" && "opacity-70")}>
        <div
          onClick={() => changeOpen(toggleOpen(open, m.id))}
          onKeyDown={altMove(m)}
          className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 hover:bg-accent/40 md:flex-nowrap"
        >
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={bodyId}
            aria-label={`${isOpen ? "Cerrar" : "Abrir"} el módulo «${m.title}»`}
            onClick={(e) => {
              e.stopPropagation();
              changeOpen(toggleOpen(open, m.id));
            }}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent"
          >
            <ChevronRight className={cn("h-4 w-4 transition-transform", isOpen && "rotate-90")} aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{m.is_extra ? "Módulo extra" : "Módulo"}</span>
              <span className="truncate text-sm font-semibold text-foreground">{m.title}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {moduleCountLabels(summary).map((t) => (
                <span key={t} className="tabular-nums">
                  {t}
                </span>
              ))}
              {extra.map((t) => (
                <span key={t}>{t}</span>
              ))}
              {stats && summary.pending > 0 && (
                <Link href={reviewHref} onClick={(e) => e.stopPropagation()} className="rounded-full bg-warn/15 px-2 py-0.5 font-medium text-foreground hover:underline">
                  {summary.pending.toLocaleString("es")} por revisar
                </Link>
              )}
              {summary.newComments > 0 && (
                <Link href={`/dashboard/portal/${productId}?tab=comunidad&espacio=clases`} onClick={(e) => e.stopPropagation()} className="rounded-full bg-warn/15 px-2 py-0.5 font-medium text-foreground hover:underline">
                  {summary.newComments === 1 ? "1 comentario nuevo" : `${summary.newComments.toLocaleString("es")} comentarios nuevos`}
                </Link>
              )}
            </div>
          </div>
          {controls(m, "w-full pl-9 md:w-auto md:pl-0")}
        </div>
        {isOpen && (
          <div id={bodyId} className="border-t border-border">
            {m.children.length > 0 && (
              <ul className="divide-y divide-border">
                {m.children.map((c) =>
                  c.kind === "submodule" ? (
                    <li key={c.id} className={cn(c.status !== "active" && "opacity-70")}>
                      <div onKeyDown={altMove(c)} className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-muted/40 py-2 pl-4 pr-3 md:pl-10">
                        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Submódulo</span>
                        <button type="button" onClick={() => setEditing(c.id)} className="min-w-0 flex-1 truncate text-left text-sm font-medium text-foreground hover:underline">
                          {c.title}
                          {notes(c).length ? <span className="ml-2 text-xs font-normal text-muted-foreground">{notes(c).join(" · ")}</span> : null}
                        </button>
                        {controls(c)}
                      </div>
                      {c.children.length > 0 && <ul className="divide-y divide-border border-t border-border">{c.children.map((l) => lessonRow(l, true))}</ul>}
                      {canManage && (
                        <div className="border-t border-border py-1.5 pl-10 md:pl-14">
                          <button type="button" onClick={() => setAdding({ kind: "lesson", parentId: c.id })} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
                            <Plus className="h-3 w-3" aria-hidden /> Clase en «{c.title}»
                          </button>
                        </div>
                      )}
                    </li>
                  ) : (
                    lessonRow(c, false)
                  ),
                )}
              </ul>
            )}
            {addButtons(m)}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-3">
      {tree.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hay contenido. Empezá con un módulo: lo nuevo nace inactivo, así podés armarlo antes de que lo vean.</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {statsLine ? `${statsLine}. ` : ""}Tocá un módulo para ver sus clases y actividades.
          </p>
          <ul className="space-y-2.5">
            {tree.map((n) =>
              n.kind === "module" || n.kind === "submodule" ? (
                moduleCard(n)
              ) : (
                <li key={n.id} className="overflow-hidden rounded-xl border border-border bg-card">
                  <ul>{lessonRow(n, false)}</ul>
                </li>
              ),
            )}
          </ul>
        </>
      )}
      <p className="text-xs text-muted-foreground">Alt + ↑ / ↓ mueve la fila con el teclado. Lo inactivo no existe para el estudiante; lo archivado se oculta y conserva el avance.</p>
      {msg && (
        <p role="alert" className="text-sm text-destructive">
          {msg}
        </p>
      )}
      {adding && (
        <div role="dialog" aria-modal="true" aria-label="Agregar" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-xl border border-border bg-background p-4 shadow-xl">
            <h3 className="text-sm font-semibold">{adding.kind === "module" ? "Nuevo módulo" : adding.kind === "submodule" ? "Nuevo submódulo" : "Nueva clase"}</h3>
            <label className="block text-xs text-muted-foreground">
              Título
              <input className={fieldInput} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
            </label>
            {adding.kind === "lesson" && (
              <label className="block text-xs text-muted-foreground">
                Tipo
                <select className={fieldInput} value={lessonType} onChange={(e) => setLessonType(e.target.value)}>
                  {["video", "html", "document", "quiz", "activity"].map((t) => (
                    <option key={t} value={t}>
                      {LESSON_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdding(null)} className="rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent">
                Cancelar
              </button>
              <button type="button" onClick={add} disabled={pending || !title.trim()} className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-60">
                Agregar
              </button>
            </div>
          </div>
        </div>
      )}

      {editing && byId.get(editing) && (
        <ItemDrawer key={editing} productId={productId} item={byId.get(editing)!} rows={rows} journeyVariants={journeyVariants} canManage={canManage} canActivate={canActivate} otherPrograms={otherPrograms} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function ItemDrawer({
  productId,
  item,
  rows,
  journeyVariants,
  canManage,
  canActivate,
  otherPrograms,
  onClose,
}: {
  productId: string;
  item: ContentRow;
  rows: ContentRow[];
  journeyVariants: PickerVariant[];
  canManage: boolean;
  canActivate: boolean;
  otherPrograms: Array<{ id: string; name: string }>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description ?? "");
  const [videoUrl, setVideoUrl] = useState(item.video_url ?? "");
  const [html, setHtml] = useState(item.html_content ?? "");
  const [required, setRequired] = useState(item.required);
  const [comments, setComments] = useState(item.comments_enabled);
  const [extra, setExtra] = useState(item.is_extra === true);
  const rule = (item.unlock_rule ?? { type: "open" }) as Record<string, unknown>;
  const [ruleType, setRuleType] = useState(String(rule.type ?? "open"));
  const [ruleDate, setRuleDate] = useState(String(rule.date ?? ""));
  const [ruleDays, setRuleDays] = useState(rule.days != null ? String(rule.days) : "");
  const [display, setDisplay] = useState(String(rule.display ?? ""));
  const [lockedText, setLockedText] = useState(String((rule.display === "coming_soon" ? rule.coming_soon_text : rule.locked_text) ?? rule.locked_text ?? rule.coming_soon_text ?? ""));
  // «Se abre al completar algo»: un paso del camino o una clase / módulo (`<target>:<id>`).
  const [ruleTarget, setRuleTarget] = useState(targetValueOf(rule, rows));
  const targets = useMemo(() => unlockTargetOptions({ rows, variants: journeyVariants, selfId: item.id }), [rows, journeyVariants, item.id]);
  const staleTarget = staleTargetLabel(ruleTarget, targets);
  const [transcript, setTranscript] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  // Una clase de video también puede llevar una página: el portal la muestra debajo del video (00490).
  const hasPage = item.kind === "lesson" && (item.lesson_type === "html" || item.lesson_type === "video");

  function save() {
    const unlock: Record<string, unknown> = { type: ruleType };
    if (ruleType === "fixed_date") unlock.date = ruleDate || null;
    if (ruleType === "days_after_start") unlock.days = ruleDays === "" ? null : Number(ruleDays);
    if (ruleType === "after_complete") {
      const t = parseTargetValue(ruleTarget);
      if (t) Object.assign(unlock, { target: t.target, id: t.id });
    }
    if (ruleType !== "open" && display) unlock.display = display;
    const text = lockedText.trim();
    // Con «Próximamente» el texto es el de Próximamente; si no, el del candado (00502: reemplaza al automático).
    const comingSoon = display === "coming_soon" || (ruleType === "fixed_date" && !display);
    if (ruleType !== "open" && text) {
      if (comingSoon) unlock.coming_soon_text = text;
      else unlock.locked_text = text;
    }
    const patch: Record<string, unknown> = { title, description, required, comments_enabled: comments, unlock_rule: unlock };
    if (item.kind === "lesson" && item.lesson_type === "video") patch.video_url = videoUrl;
    if (hasPage) patch.html_content = html;
    if (item.kind === "module") patch.is_extra = extra;
    start(async () => {
      const res = await updateProgramItem(productId, item.id, patch);
      if (!res.ok) return setMsg({ kind: "error", text: res.error.message });
      setMsg({ kind: "ok", text: res.data.warning ? `Guardado. ${res.data.warning}` : "Guardado." });
      router.refresh();
    });
  }

  function upload(kind: ProgramUploadKind, file: File | undefined) {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      const res = await uploadProgramFile(productId, item.id, kind, fd);
      if (!res.ok) return setMsg({ kind: "error", text: res.error.message });
      setMsg({ kind: "ok", text: "Archivo subido." });
      router.refresh();
    });
  }

  function saveTranscript(text: string, format: "vtt" | "srt" | "txt") {
    start(async () => {
      const res = await saveLessonTranscript(productId, item.id, text, format);
      if (!res.ok) return setMsg({ kind: "error", text: res.error.message });
      setMsg({ kind: res.data.status === "ready" ? "ok" : "error", text: res.data.status === "ready" ? `Transcripción indexada (${res.data.chunks} partes).` : "La transcripción quedó guardada pero no se pudo indexar (falta conectar Voyage o falló). Se reintenta desde Conocimiento." });
      setTranscript("");
      router.refresh();
    });
  }

  const disabled = !canManage || pending;
  return (
    <div role="dialog" aria-modal="true" aria-label={item.title} className="fixed inset-0 z-50 flex justify-end bg-black/40">
      <div className="h-full w-full max-w-lg space-y-4 overflow-y-auto border-l border-border bg-background p-4 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <h3 className="truncate text-sm font-semibold">{item.title}</h3>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm text-muted-foreground hover:bg-accent">
            Cerrar
          </button>
        </div>
        <label className="block text-xs text-muted-foreground">
          Título
          <input className={fieldInput} value={title} disabled={disabled} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block text-xs text-muted-foreground">
          Descripción
          <textarea className={fieldInput} rows={3} value={description} disabled={disabled} onChange={(e) => setDescription(e.target.value)} />
        </label>
        {item.kind === "lesson" && item.lesson_type === "video" && (
          <label className="block text-xs text-muted-foreground">
            Link del video (YouTube, Vimeo, Loom, Drive o Fathom)
            <input className={fieldInput} value={videoUrl} disabled={disabled} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://" />
          </label>
        )}
        {item.kind === "lesson" && item.lesson_type === "video" && canManage && (
          <FathomPicker
            productId={productId}
            itemId={item.id}
            linked={!!item.source_call_id}
            onPicked={(url, warning) => {
              setVideoUrl(url);
              setMsg({ kind: warning ? "error" : "ok", text: warning ? `Guardado. ${warning}` : "Listo: la clase usa esa grabación de Fathom y su transcripción." });
              router.refresh();
            }}
          />
        )}
        {hasPage && (
          <div className="space-y-1">
            <label className="block text-xs text-muted-foreground">
              {item.lesson_type === "video" ? "Página debajo del video (opcional): pegala acá o subí un .html de hasta 1 MB" : "Página (pegala acá o subí un .html de hasta 1 MB)"}
              <textarea className={cn(fieldInput, "font-mono")} rows={6} value={html} disabled={disabled} onChange={(e) => setHtml(e.target.value)} />
            </label>
            {canManage && <input type="file" accept=".html,text/html" aria-label="Subir página HTML" onChange={(e) => upload("html", e.target.files?.[0])} className="text-xs" />}
          </div>
        )}
        {item.kind === "lesson" && (item.lesson_type === "quiz" || item.lesson_type === "activity") && (
          <fieldset className="space-y-2 rounded-lg border border-border p-3">
            <legend className="px-1 text-xs font-semibold">{item.lesson_type === "quiz" ? "Evaluación" : "Actividad"}</legend>
            <PortalFormEditor
              productId={productId}
              kind={item.lesson_type}
              itemId={item.id}
              canEdit={canManage}
              initial={item.portalForm ?? { name: item.title, intro: "", fields: [], quiz: {}, grading: { enabled: false }, points: item.points ?? null }}
            />
          </fieldset>
        )}
        {item.kind === "lesson" && item.lesson_type === "document" && canManage && (
          <label className="block text-xs text-muted-foreground">
            Documento PDF (hasta 20 MB){item.document_path ? " · ya hay uno cargado" : ""}
            <input type="file" accept="application/pdf" onChange={(e) => upload("document", e.target.files?.[0])} className="mt-1 block text-xs" />
          </label>
        )}
        {canManage && (
          <label className="block text-xs text-muted-foreground">
            {item.kind === "module" ? "Imagen de portada (16:9, JPG, PNG o WebP, hasta 2 MB)" : "Imagen de vista previa (JPG, PNG o WebP, hasta 2 MB)"}
            {(item.kind === "module" ? item.cover_path : item.thumbnail_path) ? " · ya hay una cargada" : ""}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => upload(item.kind === "module" ? "cover" : "thumbnail", e.target.files?.[0])} className="mt-1 block text-xs" />
          </label>
        )}
        {item.kind === "lesson" && canManage && (
          <label className="block text-xs text-muted-foreground">
            Recurso descargable (PDF, imagen, Office, zip… hasta 45 MB)
            <input type="file" onChange={(e) => upload("resource", e.target.files?.[0])} className="mt-1 block text-xs" />
          </label>
        )}
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={required} disabled={disabled} onChange={(e) => setRequired(e.target.checked)} /> Obligatoria
          </label>
          {item.kind === "module" && (
            <Tip asChild content="En el portal va en la sección Extras, sin número y fuera del avance">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={extra} disabled={disabled} onChange={(e) => setExtra(e.target.checked)} /> Extra (va en la sección Extras del portal)
              </label>
            </Tip>
          )}
          {item.kind === "lesson" && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={comments} disabled={disabled} onChange={(e) => setComments(e.target.checked)} /> Comentarios
              {item.kind === "lesson" && (
                <Link href={`/dashboard/portal/${productId}?tab=comunidad&clase=${item.id}`} className="ml-2 text-xs text-primary-ink hover:underline">
                  Ver los comentarios
                </Link>
              )}
            </label>
          )}
        </div>

        <fieldset className="space-y-2 rounded-lg border border-border p-3">
          <legend className="px-1 text-xs font-semibold">Cuándo se abre</legend>
          <select className={fieldInput} value={ruleType} disabled={disabled} onChange={(e) => setRuleType(e.target.value)}>
            <option value="open">Abierto</option>
            <option value="fixed_date">En una fecha</option>
            <option value="days_after_start">N días después de empezar</option>
            <option value="after_complete">Al completar algo</option>
            <option value="challenge_started">Al empezar el Reto</option>
            <option value="journey_item">Lo abre un paso del camino</option>
            <option value="automation">Lo abre una automatización</option>
          </select>
          {ruleType === "fixed_date" && <input type="date" className={fieldInput} value={ruleDate} disabled={disabled} onChange={(e) => setRuleDate(e.target.value)} aria-label="Fecha" />}
          {ruleType === "days_after_start" && <input type="number" min={0} className={fieldInput} value={ruleDays} disabled={disabled} onChange={(e) => setRuleDays(e.target.value)} aria-label="Días" />}
          {ruleType === "after_complete" && (
            <label className="block text-xs text-muted-foreground">
              Qué hay que completar
              <select className={fieldInput} value={ruleTarget} disabled={disabled} onChange={(e) => setRuleTarget(e.target.value)}>
                <option value="">Elegí…</option>
                {staleTarget && <option value={ruleTarget}>{staleTarget}</option>}
                {targets.journey.length > 0 && (
                  <optgroup label="Un paso del camino">
                    {targets.journey.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                {targets.program.length > 0 && (
                  <optgroup label="Una clase o un módulo">
                    {targets.program.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              {staleTarget && <span className="mt-1 block text-warn">{staleTarget}</span>}
            </label>
          )}
          {ruleType !== "open" && (
            <>
              <label className="block text-xs text-muted-foreground">
                Mientras está bloqueado se ve
                <select className={fieldInput} value={display} disabled={disabled} onChange={(e) => setDisplay(e.target.value)}>
                  <option value="">{ruleType === "fixed_date" ? "Próximamente (por defecto)" : "Con candado (por defecto)"}</option>
                  <option value="locked">Con candado</option>
                  <option value="coming_soon">Próximamente</option>
                  <option value="hidden">Oculto</option>
                </select>
              </label>
              {display !== "hidden" && (
                <label className="block text-xs text-muted-foreground">
                  Texto que ve el estudiante (hasta 80, opcional)
                  <input className={fieldInput} maxLength={80} value={lockedText} disabled={disabled} placeholder={autoLockText(ruleType, display)} onChange={(e) => setLockedText(e.target.value)} />
                </label>
              )}
            </>
          )}
        </fieldset>

        {item.kind === "lesson" && item.lesson_type === "video" && canManage && (
          <fieldset className="space-y-2 rounded-lg border border-border p-3">
            <legend className="px-1 text-xs font-semibold">Transcripción</legend>
            {(() => {
              const b = transcriptBadge(item.transcript ?? (item.hasTranscript ? { status: "ready", chunks: null, at: null } : null));
              return (
                <div
                  role="status"
                  className={cn(
                    "flex items-start gap-2 rounded-lg px-3 py-2 text-xs",
                    b.tone === "ok" && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                    b.tone === "warn" && "bg-warn/15 text-foreground",
                    b.tone === "missing" && "bg-muted text-muted-foreground",
                  )}
                >
                  <span className="font-semibold">{b.tone === "ok" ? "✓ " : ""}{b.label}</span>
                  <span>{b.detail}</span>
                </div>
              );
            })()}
            <p className="text-xs text-muted-foreground">
              {item.hasTranscript
                ? "El estudiante no la ve: la usa el tutor para responder y citar el minuto. Para reemplazarla, subí otro archivo o pegá el texto nuevo."
                : "El tutor solo usa las clases con transcripción. Con .vtt o .srt se guarda el segundo de cada parte."}
            </p>
            <input
              type="file"
              accept=".vtt,.srt,.txt,text/plain,text/vtt"
              aria-label="Subir transcripción"
              className="text-xs"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                const fmt = f ? transcriptFormat(f.name) : null;
                if (!f || !fmt) return setMsg({ kind: "error", text: "Subí un archivo .vtt, .srt o .txt" });
                saveTranscript(await f.text(), fmt);
              }}
            />
            <textarea className={fieldInput} rows={4} value={transcript} onChange={(e) => setTranscript(e.target.value)} placeholder={item.hasTranscript ? "Pegá acá el texto nuevo para reemplazarla" : "O pegá el texto acá"} />
            <button type="button" onClick={() => saveTranscript(transcript, "txt")} disabled={pending || !transcript.trim()} className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-accent disabled:opacity-60">
              {item.hasTranscript ? "Reemplazar transcripción" : "Guardar transcripción"}
            </button>
          </fieldset>
        )}

        {canManage && item.kind !== "submodule" && otherPrograms.length > 0 && (
          <CopyToProgram productId={productId} itemId={item.id} programs={otherPrograms} onDone={(text) => setMsg({ kind: "ok", text })} onError={(text) => setMsg({ kind: "error", text })} />
        )}

        {msg && (
          <p role="status" className={msg.kind === "ok" ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
            {msg.text}
          </p>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          {canActivate && item.status !== "archived" ? (
            <button
              type="button"
              onClick={() =>
                window.confirm("¿Archivar? Se oculta para todos y conserva el avance.") &&
                start(async () => {
                  const res = await setProgramItemStatus(productId, item.id, "archived");
                  if (!res.ok) return setMsg({ kind: "error", text: res.error.message });
                  onClose();
                  router.refresh();
                })
              }
              className="rounded-lg px-3 py-1.5 text-sm text-destructive hover:bg-accent"
            >
              Archivar
            </button>
          ) : (
            <span />
          )}
          {canManage && (
            <button type="button" onClick={save} disabled={pending} className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-60">
              {pending ? "Guardando…" : "Guardar"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** «Copiar a otro programa» (F50): copias nuevas e inactivas en el programa elegido. */
function CopyToProgram({ productId, itemId, programs, onDone, onError }: { productId: string; itemId: string; programs: Array<{ id: string; name: string }>; onDone: (t: string) => void; onError: (t: string) => void }) {
  const [target, setTarget] = useState(programs[0]?.id ?? "");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border p-3">
      <label className="min-w-0 flex-1 text-xs text-muted-foreground">
        Copiar a otro programa
        <select className="mt-1 h-9 w-full rounded-lg border border-border bg-background px-2 text-sm text-foreground" value={target} onChange={(e) => setTarget(e.target.value)}>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={pending || !target}
        onClick={() =>
          start(async () => {
            const res = await copyProgramItemToProduct(productId, itemId, target);
            if (!res.ok) return onError(res.error.message);
            onDone(`Copiado (${res.data.count === 1 ? "1 ítem" : `${res.data.count} ítems`}). La copia quedó inactiva en el otro programa.`);
          })
        }
        className="h-9 rounded-lg border border-border px-3 text-sm hover:bg-accent disabled:opacity-60"
      >
        {pending ? "Copiando…" : "Copiar"}
      </button>
    </div>
  );
}

/**
 * «Elegir un Fathom» (F46): las grabaciones de Fathom del equipo, con buscador. Guarda `source_call_id`, el link
 * compartido y la transcripción. Con link compartido, el video se ve dentro del portal (`/embed/`); si no, el portal
 * muestra «Ver la grabación». Sin Fathom conectado, lleva a Integraciones.
 */
function FathomPicker({ productId, itemId, linked, onPicked }: { productId: string; itemId: string; linked: boolean; onPicked: (videoUrl: string, warning: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ connected: boolean; calls: Array<{ id: string; title: string; recorded_at: string; shared: boolean }> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const timeZone = useViewerTimezone();
  const when = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric", timeZone });

  function load(text: string) {
    setQ(text);
    start(async () => {
      const r = await listFathomForLesson(text);
      if (r.ok) setData(r.data);
      else setError(r.error.message);
    });
  }
  function pick(callId: string) {
    setError(null);
    start(async () => {
      const r = await pickFathomForLesson(productId, itemId, callId);
      if (!r.ok) return setError(r.error.message);
      setOpen(false);
      onPicked(r.data.videoUrl, r.data.warning);
    });
  }

  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => { setOpen(!open); if (!open) load(""); }} className="rounded-md border border-border px-2 py-1 text-sm hover:bg-accent">
          Elegir un Fathom
        </button>
        {linked && <span className="text-muted-foreground">Usa una grabación de Fathom: con link compartido se ve dentro del portal.</span>}
      </div>
      {open && (
        <div className="space-y-2 rounded-lg border border-border p-2">
          {data && !data.connected ? (
            <p className="text-sm">
              Fathom no está conectado.{" "}
              <Link href="/dashboard/settings/integrations" className="font-medium text-primary-ink hover:underline">
                Conectalo en Integraciones
              </Link>
            </p>
          ) : (
            <>
              <input value={q} onChange={(e) => load(e.target.value)} placeholder="Buscar una grabación…" aria-label="Buscar una grabación de Fathom" className={fieldInput} />
              {data && data.calls.length === 0 ? (
                <p className="text-muted-foreground">No hay grabaciones{q ? " con ese nombre" : ""}.</p>
              ) : (
                <ul className="max-h-56 divide-y divide-border overflow-auto rounded-md border border-border text-sm" aria-busy={pending}>
                  {(data?.calls ?? []).map((c) => (
                    <li key={c.id} className="flex items-center gap-2 px-2 py-1.5">
                      <span className="min-w-0 flex-1 truncate">
                        {c.title} <span className="text-xs text-muted-foreground">· {when.format(new Date(c.recorded_at))}{c.shared ? "" : " · sin link compartido"}</span>
                      </span>
                      <button type="button" disabled={pending} onClick={() => pick(c.id)} className="text-xs font-medium text-primary-ink hover:underline">
                        Usar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
