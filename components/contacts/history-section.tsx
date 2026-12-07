"use client";

import { useViewerTimezone } from "@/components/dashboard-chrome";
import { useState, type ReactNode } from "react";
import {
  Bot,
  CalendarDays,
  CircleDollarSign,
  CircleDot,
  Flag,
  FileText,
  Mail,
  Palette,
  Phone,
  Repeat,
  SquareCheckBig,
  Star,
  Tag,
  Upload,
  User,
  UserCheck,
  Workflow,
  Circle,
  type LucideIcon,
} from "lucide-react";
import { CONTACT_FIELDS } from "@/lib/contacts/fields";
import { describeHistoryItem, type AuditHistoryItem, type HistoryItem } from "@/lib/contacts/history";
import {
  deliveryTone,
  historyVisual,
  type DeliveryTone,
  type HistoryCategory,
  type HistoryTone,
} from "@/lib/contacts/history-visual";
import type { AuditAction, Json } from "@/lib/types/database";
import { EMAIL_STATUS_LABELS, emailStatusSourceLabel, isEmailStatus } from "@/lib/email/subscription";
import {
  CALL_ACTION_LABELS, // @plantilla-quitar(llamadas)
  COMMISSION_ACTION_LABELS, // @plantilla-quitar(comisiones)
  FINANCE_ACTION_LABELS, // @plantilla-quitar(finanzas)
  DESIGN_ACTION_LABELS, // @plantilla-quitar(disenador)
  FORM_ACTION_LABELS,
  SALE_ACTION_LABELS,
} from "@/lib/audit-history";
import { EmptyHint, Section, formatDateTime } from "./ui";

/**
 * Historial del contacto: todo lo que le paso, en un solo orden.
 *
 * Junta lo que el sistema anota del contacto (el `audit_log`) con lo
 * AUTOMATICO: las automatizaciones que corrieron (con su nombre), las
 * secuencias en las que lo inscribieron y los emails automaticos que le
 * salieron. Los mensajes de chat no van: ya estan en Conversaciones. Como se
 * arma, en `lib/contacts/history.ts`.
 *
 * Ojo con lo del audit: la RLS de audit_log deja que un Member lea solo sus
 * propias acciones. O sea, un Member ve su historial y un Owner/Admin ve el de
 * todos. No es un bug de la pantalla.
 */

/** Cuantas entradas se ven de entrada; el resto, con "Ver más". */
const INITIAL_VISIBLE = 15;

type HistoryEntry = AuditHistoryItem;

const ACTION_LABELS: Record<AuditAction, string> = {
  // Propuestas de la IA y reglas aprendidas (00441, 00442): se ven en Agentes IA, no en la ficha.
  "ai_proposal.approved": "aprobó una propuesta de la IA",
  "ai_proposal.rejected": "rechazó una propuesta de la IA",
  "ai_rule.proposed": "propuso una regla aprendida",
  "ai_rule.accepted": "aceptó una regla aprendida",
  "ai_rule.discarded": "descartó una regla aprendida",
  "ai_rule.retired": "retiró una regla aprendida",
  "cap_changed": "cambió el tope de gasto de una tarea de IA",
  // La Papelera (00410): eliminar un registro y restaurarlo.
  "trash.deleted": "lo eliminó (quedó en la Papelera)",
  "trash.restored": "lo restauró desde la Papelera",
  // Cola de WhatsApp (00420): se audita sobre el workspace o el envío; no se ve en la ficha de un contacto.
  "send_queue.paused": "pausó un envío de la cola de WhatsApp",
  "send_queue.resumed": "reanudó un envío de la cola de WhatsApp",
  "send_queue.bulk_paused": "pausó varios envíos de la cola de WhatsApp",
  "send_queue.bulk_resumed": "reanudó varios envíos de la cola de WhatsApp",
  "send_queue.emptied": "vació la cola de WhatsApp",
  "send_queue.warmup": "cambió el calentamiento del número de WhatsApp",
  "send_queue.settings": "cambió los ajustes de la cola de WhatsApp",
  "send_queue.schedule_applied": "aplicó el horario de la cola de WhatsApp",
  // El historial de un anuncio (entity meta_ad) no se muestra en la ficha del contacto; las etiquetas existen por el tipo.
  // Extra I (MP): los métodos de pago del negocio se auditan sobre el workspace; no se ven en la ficha de un contacto.  @plantilla-quitar(ventas)
  "payment_methods.updated": "cambió los métodos de pago", // @plantilla-quitar(ventas)
  "content_link.linked": "vinculó el anuncio con una pieza de contenido",
  "content_link.unlinked": "desvinculó el anuncio de su pieza de contenido",
  "transcript.updated": "editó la transcripción del video del anuncio",
  "transcript.cleared": "borró la transcripción del video del anuncio",
  // Pipeline (00245): el cambio de estado se ve con su propia entrada (contact_status_changes);
  // la del agente queda en el audit para poder revertirla.
  // La guardia de entrega (00287): se audita sobre el workspace; no se ve en la ficha de un contacto.
  "email_marketing.paused": "se pausaron los emails de marketing",
  "email_marketing.resumed": "reanudó los emails de marketing",
  "email_marketing.settings": "cambió el tope de emails de marketing",
  setter_status: "cambió el estado de setter",
  "contact_statuses.updated": "cambió las listas de estados",
  // Calificación (00329): el cambio se ve con su propia entrada (contact_qualification_changes).
  qualification: "cambió la calificación",
  "qualification_settings.updated": "cambió los niveles de calificación",
  create: "creó el contacto",
  update: "editó el contacto",
  email_status: "cambió el estado de email",
  email_status_inherit_failed: "no pudo heredar el estado de email (quedó anotado para revisar)",
  delete: "eliminó el contacto",
  restore: "restauró el contacto",
  assign: "cambió la asignación",
  link: "vinculó el contacto",
  import: "importó el contacto",
  do_not_contact: "cambió la marca de no contactar",
  known: "cambió la marca de conocido",
  customer: "cambió la marca de cliente",
  automation_triggered: "disparó una automatización",
  enroll: "lo inscribió en una secuencia",
  collision_detected: "quedó en más de una secuencia por el mismo canal",
  collision_resolved: "resolvió la colisión de secuencias",
  sequence_paused: "pausó las secuencias del contacto",
  sequence_resumed: "reanudó una secuencia del contacto",
  human_takeover: "derivó la conversación a una persona",
  agent_toggled: "cambió el agente de IA en la conversación",
  agent_paused: "pausó el agente de IA",
  agent_resumed: "reanudó el agente de IA",
  prompt_version: "cambió el prompt del agente",
  model_changed: "cambió el modelo de una tarea de IA",
  tag: "etiquetó el contacto",
  temperature: "cambió la temperatura del lead",
  followup: "programó el próximo seguimiento",
  summary: "guardó el resumen del agente",
  revert: "revirtió una acción del agente",
  whatsapp_handoff: "pasó el lead a WhatsApp",
  tag_effect: "aplicó el efecto de una etiqueta",
  // Mejoras de Chat: el asistente no pudo entender un mensaje (F10, F11).
  needs_human: "derivó la conversación porque no pudo entender un mensaje",
  needs_human_resolved: "marcó la conversación como vista",
  // Agenda (Etapa 4). Las de agenda con entity_type = 'booking' se muestran
  // en el detalle de la agenda; aca quedan por si alguna cae en el contacto.
  "scheduling_profile.created": "creó su perfil de agenda",
  "scheduling_profile.updated": "editó su perfil de agenda",
  "google_calendar.connected": "conectó una cuenta de Google Calendar",
  "google_calendar.disconnected": "desconectó una cuenta de Google Calendar",
  "schedule.created": "creó un horario",
  "schedule.updated": "editó un horario",
  "schedule.deleted": "borró un horario",
  "out_of_office.created": "cargó un tiempo fuera",
  "out_of_office.updated": "editó un tiempo fuera",
  "out_of_office.deleted": "borró un tiempo fuera",
  "category.created": "creó una categoría de agenda",
  "category.updated": "editó una categoría de agenda",
  "category.archived": "archivó una categoría de agenda",
  "event_type.created": "creó un evento de agenda",
  "event_type.updated": "editó un evento de agenda",
  "event_type.host_changed": "cambió el anfitrión de un evento de agenda",
  "event_type.round_robin_rules": "cambió las reglas de un evento rotatorio",
  "event_type.round_robin_add": "sumó a una persona a un evento rotatorio",
  "event_type.round_robin_update": "cambió a una persona de un evento rotatorio",
  "event_type.round_robin_pause": "pausó a una persona de un evento rotatorio",
  "event_type.round_robin_resume": "reactivó a una persona de un evento rotatorio",
  "event_type.round_robin_remove": "quitó a una persona de un evento rotatorio",
  "event_type.round_robin_move": "reordenó un evento rotatorio",
  "workspace.scheduling_username": "cambió el usuario de agenda del negocio",
  "event_type.deleted": "borró un evento de agenda",
  "booking.created": "agendó una llamada",
  "booking.rescheduled": "reagendó una llamada",
  "booking.cancelled": "canceló una llamada",
  "booking.reopened": "reabrió una llamada cancelada",
  "booking.updated": "editó una agenda",
  "booking.status_changed": "cambió el estado de una agenda",
  "booking.sync_ok": "sincronizó la agenda con Google",
  "booking.sync_failed": "no pudo sincronizar la agenda con Google",
  "booking.google_move_rejected": "no pudo mover la reunión a la hora elegida en Google (estaba ocupada)",
  "booking.slot_released": "liberó el espacio de una agenda",
  "booking.slot_occupied": "volvió a ocupar el espacio de una agenda",
  "booking.host_changed": "reasignó el anfitrión de una agenda",
  agent_asset_sent: "mandó un recurso de audio de la banca",
  // Webhooks entrantes: son del endpoint, no del contacto; quedan por si alguna cae en la ficha.  @plantilla-quitar(webhooks)
  "webhook_endpoint.created": "creó un endpoint de webhooks", // @plantilla-quitar(webhooks)
  "webhook_endpoint.updated": "editó un endpoint de webhooks", // @plantilla-quitar(webhooks)
  "webhook_endpoint.paused": "pausó un endpoint de webhooks", // @plantilla-quitar(webhooks)
  "webhook_endpoint.resumed": "reanudó un endpoint de webhooks", // @plantilla-quitar(webhooks)
  "webhook_endpoint.token_regenerated": "regeneró la URL de un endpoint de webhooks", // @plantilla-quitar(webhooks)
  "webhook_endpoint.secret_changed": "cambió el secreto de un endpoint de webhooks", // @plantilla-quitar(webhooks)
  "webhook_endpoint.sample_saved": "guardó un ejemplo de un endpoint de webhooks", // @plantilla-quitar(webhooks)
  "webhook_endpoint.deleted": "borró un endpoint de webhooks", // @plantilla-quitar(webhooks)
  "webhook_endpoint.reprocessed": "reprocesó un envío de webhooks", // @plantilla-quitar(webhooks)
  "task.created": "creó una tarea", // @plantilla-quitar(tareas)
  "task.updated": "editó una tarea", // @plantilla-quitar(tareas)
  "task.reopened": "reabrió una tarea", // @plantilla-quitar(tareas)
  "task.completed": "completó una tarea", // @plantilla-quitar(tareas)
  "task.date_shifted": "movió la fecha de una tarea", // @plantilla-quitar(tareas)
  "task.blockers_changed": "cambió las dependencias de una tarea", // @plantilla-quitar(tareas)
  "task.deleted": "borró una tarea", // @plantilla-quitar(tareas)
  // Servicios A4: no se ven en la ficha de un contacto (son de una agenda, un paso o el negocio); existen por el tipo.
  "svc.call_missing_recording": "avisó que una reunión terminó sin grabación", // @plantilla-quitar(servicios)
  "svc.evidence_added": "adjuntó evidencia a un paso", // @plantilla-quitar(servicios)
  "svc.evidence_removed": "quitó evidencia de un paso", // @plantilla-quitar(servicios)
  "svc.capacity_changed": "cambió los topes de cartera", // @plantilla-quitar(servicios)
  "svc.task_closed_by_service": "cerró una tarea al terminar el servicio", // @plantilla-quitar(servicios)
  "svc.upgrade_interest": "tocó la invitación para pasarse", // @plantilla-quitar(servicios)
  ...CALL_ACTION_LABELS, // @plantilla-quitar(llamadas)
  ...COMMISSION_ACTION_LABELS, // @plantilla-quitar(comisiones)
  ...FINANCE_ACTION_LABELS, // @plantilla-quitar(finanzas)
  ...FORM_ACTION_LABELS,
  ...SALE_ACTION_LABELS,
  ...DESIGN_ACTION_LABELS, // @plantilla-quitar(disenador)
};

const FIELD_LABELS: Record<string, string> = {
  ...Object.fromEntries(CONTACT_FIELDS.map((f) => [f.key, f.label])),
  setter_id: "Setter",
  vendedor_id: "Vendedor",
  referred_by_user_id: "Referido por (persona)",
  referred_by_contact_id: "Referido por (contacto)",
  assignment_locked_at: "Asignado a mano",
  do_not_contact: "No contactar",
  do_not_contact_reason: "Motivo de no contactar",
  is_known: "Conocido",
  is_customer: "Cliente",
  email_status: "Estado de email",
  interest_product: "Producto de interés",
  tags: "Tags",
};

export function HistorySection({ items }: { items: HistoryItem[] }) {
  const timeZone = useViewerTimezone();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items : items.slice(0, INITIAL_VISIBLE);
  const hidden = items.length - shown.length;

  return (
    <Section title="Historial">
      {items.length === 0 ? (
        <EmptyHint>
          Todavía no hay nada en el historial de este contacto: ni cambios, ni automatizaciones, ni emails automáticos.
        </EmptyHint>
      ) : (
        <>
          <ol className="space-y-2">
            {shown.map((item) => {
              const visual = historyVisual(item);
              return item.source === "audit" ? (
                <HistoryCard key={item.id} category={visual.category} tone={visual.tone}>
                  <p className="text-sm">
                    <span className="font-medium">{item.actorLabel}</span> {auditText(item)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(item.at, timeZone)}</p>
                  {renderChanges(item.changes)}
                  {renderLinkNote(item)}
                  {renderImportNote(item)}
                  {renderTagEffectNote(item)}
                  {renderEmailStatusNote(item)}
                </HistoryCard>
              ) : (
                <HistoryCard key={item.id} category={visual.category} tone={visual.tone}>
                  <p className="text-sm">
                    <span className="font-medium">{describeHistoryItem(item).actor}</span> {describeHistoryItem(item).text}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(item.at, timeZone)}</p>
                  {item.source === "email" && item.delivery.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {item.delivery.map((label) => (
                        <DeliveryBadge key={label} label={label} />
                      ))}
                    </div>
                  )}
                  {(item.source === "status" || item.source === "qualification") && item.reason && (
                    <p className="mt-1 text-xs text-muted-foreground">Motivo: {item.reason}</p>
                  )}
                </HistoryCard>
              );
            })}
          </ol>
          {hidden > 0 && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-3 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Ver más ({hidden})
            </button>
          )}
        </>
      )}
    </Section>
  );
}

const CATEGORY_ICONS: Record<HistoryCategory, LucideIcon> = {
  email: Mail,
  flow: Workflow,
  sequence: Repeat,
  booking: CalendarDays,
  sale: CircleDollarSign,
  call: Phone,
  form: FileText,
  task: SquareCheckBig,
  tag: Tag,
  status: CircleDot,
  qualification: Star,
  assign: UserCheck,
  agent: Bot,
  contact: User,
  flag: Flag,
  import: Upload,
  design: Palette,
  other: Circle,
};

/** Colores suaves: un fondo al 10 % y la letra del mismo tono, claro y oscuro. */
const TONE_CLASSES: Record<HistoryTone, string> = {
  sky: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  orange: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
  green: "bg-green-500/10 text-green-600 dark:text-green-400",
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  cyan: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
  amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  pink: "bg-pink-500/10 text-pink-600 dark:text-pink-400",
  slate: "bg-muted text-disabled-foreground",
};

const DELIVERY_CLASSES: Record<DeliveryTone, string> = {
  good: "border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-400",
  bad: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  warn: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  neutral: "border-border bg-muted text-disabled-foreground",
};

function HistoryCard({
  category,
  tone,
  children,
}: {
  category: HistoryCategory;
  tone: HistoryTone;
  children: ReactNode;
}) {
  const Icon = CATEGORY_ICONS[category];
  return (
    <li className="flex gap-3 rounded-lg border border-border p-3">
      <span
        aria-hidden
        className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${TONE_CLASSES[tone]}`}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

function DeliveryBadge({ label }: { label: string }) {
  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${DELIVERY_CLASSES[deliveryTone(label)]}`}
    >
      {label}
    </span>
  );
}

/** Lo que hizo una entrada del audit; una automatizacion dice cual (por su nombre). */
function auditText(entry: HistoryEntry): string {
  if (entry.action === "automation_triggered" && entry.flowName) {
    return `disparó la automatización «${entry.flowName}»`;
  }
  // Un contacto que ya existía y vino en una planilla (lib/actions/csv-import.ts).
  const fileName = importFileName(entry);
  if (fileName) return `lo encontró en la importación «${fileName}»`;
  return ACTION_LABELS[entry.action as AuditAction] ?? entry.action;
}

function renderChanges(changes: Json | null) {
  if (!changes || typeof changes !== "object" || Array.isArray(changes)) return null;

  const entries = Object.entries(changes as Record<string, unknown>);
  if (entries.length === 0) return null;

  return (
    <ul className="mt-2 space-y-0.5">
      {entries.map(([field, delta]) => {
        const change = delta as { old?: unknown; new?: unknown } | null;
        return (
          <li key={field} className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {FIELD_LABELS[field] ?? field.replace(/^custom:/, "")}
            </span>
            : {display(change?.old, field)} → {display(change?.new, field)}
          </li>
        );
      })}
    </ul>
  );
}

function importFileName({ action, metadata }: HistoryEntry): string | null {
  if (action !== "import" || !metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const name = (metadata as Record<string, unknown>).file_name;
  return typeof name === "string" && name ? name : null;
}

/**
 * La importación sobre un contacto que ya existía: qué datos completó. No es
 * su origen (no cambia la atribución), solo deja constancia.
 */
function renderImportNote(entry: HistoryEntry) {
  if (!importFileName(entry)) return null;
  const meta = entry.metadata as Record<string, unknown>;
  const filled = Array.isArray(meta.filled) ? (meta.filled as unknown[]).filter((f): f is string => typeof f === "string") : [];
  const labels = filled.map((f) => FIELD_LABELS[f] ?? f.replace(/^custom:/, ""));
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      {labels.length > 0 ? `Completó: ${labels.join(", ")}.` : "No completó ningún dato (ya los tenía)."} La atribución
      no cambia: la importación no fue su origen.
    </p>
  );
}

/** Las vinculaciones automaticas no tienen "changes": el dato util es el motivo. */
function renderLinkNote({ action, metadata }: HistoryEntry) {
  if (action !== "link" || !metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }

  const meta = metadata as Record<string, unknown>;
  const reason = typeof meta.linked_by === "string" ? meta.linked_by : null;
  const automatic = meta.automatic === true;

  const REASONS: Record<string, string> = {
    phone: "coincidió el teléfono",
    email: "coincidió el email",
    username: "coincidió el usuario de la red",
    channel: "ya conocíamos a este remitente",
  };

  return (
    <p className="mt-1 text-xs text-muted-foreground">
      {automatic ? "Automático" : "Manual"}
      {reason && ` · ${REASONS[reason] ?? reason}`}
    </p>
  );
}

/**
 * Una etiqueta con efecto (00073): las dos consecuencias en lenguaje llano.
 * Lo escriben los triggers de la base, con quien puso o saco la etiqueta.
 */
function renderTagEffectNote({ action, metadata }: HistoryEntry) {
  if (action !== "tag_effect" || !metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const meta = metadata as Record<string, unknown>;
  const tag = typeof meta.tag_name === "string" ? `«${meta.tag_name}»` : "una etiqueta borrada";
  const count = (key: string) => (Array.isArray(meta[key]) ? (meta[key] as unknown[]).length : 0);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  if (meta.removed === true) {
    const restored = count("conversations_restored");
    const still = count("conversations_still_disabled");
    return (
      <p className="mt-1 text-xs text-muted-foreground">
        Se sacó {tag}.{" "}
        {still > 0
          ? `El agente sigue apagado en ${plural(still, "conversación", "conversaciones")} por otra etiqueta.`
          : restored > 0
            ? `${plural(restored, "conversación volvió", "conversaciones volvieron")} a heredar el agente del canal.`
            : "No había conversaciones apagadas por la etiqueta."}{" "}
        La asignación no cambia.
      </p>
    );
  }

  const off = count("conversations_forced_off");
  const origin = meta.origin === "new_conversation" ? " (conversación nueva)" : meta.origin === "contact_merge" ? " (fusión de contactos)" : "";
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      {tag}
      {origin}:{" "}
      {off > 0 ? `el agente quedó apagado en ${plural(off, "conversación", "conversaciones")}` : "sin conversaciones para apagar"}
      {typeof meta.assigned_to === "string" ? "; setter y vendedor pasaron a la persona de la etiqueta." : "."}
    </p>
  );
}

/** El cambio de estado de email (00271): de donde vino, el motivo y cuantas secuencias pauso. */
function renderEmailStatusNote({ action, metadata }: HistoryEntry) {
  if (action !== "email_status" || !metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const meta = metadata as Record<string, unknown>;
  const parts = [emailStatusSourceLabel(typeof meta.source === "string" ? meta.source : null)];
  if (typeof meta.reason === "string" && meta.reason) parts.push(`motivo: ${meta.reason}`);
  if (typeof meta.original_source === "string" && meta.original_source) parts.push(`en el otro sistema: ${meta.original_source}`);
  const paused = typeof meta.enrollments_paused === "number" ? meta.enrollments_paused : 0;
  if (paused > 0) parts.push(`${paused} ${paused === 1 ? "secuencia pausada" : "secuencias pausadas"}`);
  return <p className="mt-1 text-xs text-muted-foreground">{parts.join(" · ")}</p>;
}

function display(value: unknown, field?: string): string {
  if (field === "email_status" && isEmailStatus(value)) return EMAIL_STATUS_LABELS[value];
  if (value === null || value === undefined || value === "") return "vacío";
  if (typeof value === "boolean") return value ? "sí" : "no";
  return String(value);
}
