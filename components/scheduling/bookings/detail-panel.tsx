"use client";

/**
 * El detalle de una agenda (F36): un panel lateral con el estado, las
 * acciones del anfitrión, las respuestas de la reserva, las notas internas
 * y el historial.
 *
 * El estado se cambia desde acá con el menú: es el camino que no depende de
 * arrastrar nada. Los estados que todavía no se pueden usar aparecen
 * deshabilitados con el motivo, en vez de esconderse.
 */

import { SIDE_PANEL_BACKDROP_CLASS, SIDE_PANEL_CLASS } from "./side-panel";
import { EntryUrlBlock } from "@/components/attribution/entry-url-block";
import { MetaMatchControl } from "@/components/attribution/meta-match-control";
import { LastClicksBlock } from "@/components/attribution/last-click";
import { attributionSections, bestEntryUrl } from "@/lib/attribution/attribution-view";
import type { MetaLink } from "@/lib/attribution/meta-link";
import type { BookingTouchView } from "@/lib/attribution/last-touches";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2, Mail, MessageCircle, Video, X } from "lucide-react";
import { Tip } from "@/components/ui/tooltip";
import { UnreadBadge, unreadText } from "@/components/ui/unread-badge";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { useAutosave, type AutosaveStatus } from "./use-autosave";
import { PortalMenu, PortalMenuItem, PortalMenuLabel } from "@/components/ui/portal-menu";
import { getDmLink } from "@/lib/contacts/links";
import { InlineField } from "@/components/contacts/inline-field";
import type { BookingAnswer } from "@/lib/scheduling/booking-detail-view";
import type { BookingStatus } from "@/lib/scheduling/types";
import { BOOKING_STATUSES, evaluateTransition, groupOf, isActive, statusDef, TRANSITION_REASON_TEXT } from "@/lib/scheduling/booking-status";
import { needsOutcome } from "@/lib/scheduling/bookings-view";
import { capitalize, formatDateTimeWithZone } from "@/lib/scheduling/booker/format";
import { categoryTree, type CategoryRow } from "@/lib/scheduling/categories";
import { meetJoinHref, waitingForMeet } from "@/lib/scheduling/meet-link";
import { changeBookingStatus, cancelBookingAsHost, reopenBookingAsHost, fixBookingCategory, getBookingMeetState, occupyBookingSlotAsHost, reassignBookingHostAsHost, releaseBookingSlotAsHost, retryBookingSync, updateBookingDetails, updateBookingLocation } from "@/lib/actions/scheduling/bookings";
import { canEditLocation, canEditWhen, locationKindOf, type LocationKind } from "@/lib/scheduling/booking/edit-rules";
import { EditWhenDialog } from "./edit-when-dialog";
import { StartWhatsappButton } from "./start-whatsapp-button";
import { StatusChip, SlotReleasedChip, statusDotClass } from "./status-chip";
import { CallSectionList } from "@/components/calls/call-section-list"; // @plantilla-quitar(llamadas)
import type { CallSectionRow } from "@/lib/calls/contact-section"; // @plantilla-quitar(llamadas)
import { SaleWizard } from "@/components/sales/wizard/sale-wizard"; // @plantilla-quitar(ventas)
import type { WizardConfig, WizardInitial } from "@/components/sales/wizard/types"; // @plantilla-quitar(ventas)
import { StatusChip as SaleStatusChip } from "@/components/sales/sales-list"; // @plantilla-quitar(ventas)
import { formatMoney } from "@/lib/shared/format";
import { DeleteButton } from "@/components/trash/delete-dialog";
import { useReturnTo } from "@/components/ui/return-link";

export interface BookingDetailData {
  id: string;
  uid: string;
  title: string;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  hostUserId: string;
  hostName: string;
  hostTimezone: string;
  inviteeTimezone: string;
  contactId: string;
  contactName: string | null;
  bookerEmail: string | null;
  bookerPhone: string | null;
  responses: BookingAnswer[];
  /** El chat de WhatsApp de este contacto en la bandeja (el más reciente), si hay uno y quien mira puede verlo. */
  whatsappConversationId: string | null;
  /** Mensajes sin leer en sus chats de WhatsApp que quien mira puede ver. */
  whatsappUnread: number;
  /** Su conversación de email en la bandeja (la más reciente), si hay y quien mira puede verla. */
  emailConversationId: string | null;
  /** Emails suyos sin leer en la bandeja que quien mira puede ver. */
  emailUnread: number;
  /** Si la reunión ya tiene evento en Google: sin él no hay nada que recrear al reasignar. */
  hasGoogleEvent: boolean;
  /** 00510: pasada al sistema desde Google Calendar. */
  googleImport?: { organizerSelf: boolean } | null;
  /** Evento rotatorio (00557): por qué le tocó a esa persona. */
  assignmentReason?: string | null;
  internalNotes: string | null;
  locationType: string | null;
  locationText: string | null;
  meetUrl: string | null;
  /** Si quien atiende puede tener un Google Meet en esta reunión (editar la ubicación). */
  meetAvailable: boolean;
  origin: string;
  categoryId: string | null;
  categoryLabel: string;
  syncStatus: string;
  syncError: string | null;
  rescheduleUrl: string;
  history: Array<{ id: string; text: string; at: string }>;
  /** De dónde vino el lead que agendó: solo texto. Vacía si se agendó a mano o por el agente. */
  attribution: Record<string, string>;
  /** El vínculo con Meta de su toque o, si no tiene, de un toque anterior del contacto. */
  metaLink: MetaLink | null;
  /** Los últimos toques del contacto antes de agendar (el primero es el «último click»), de cualquier canal. */
  lastTouches: BookingTouchView[];
  /** Agenda v2: su horario dejó de contar como ocupado. null = nunca se liberó. */
  slotReleasedAt: string | null;
  /** Las respuestas del formulario del que viene la reunión (00540), si quien mira las puede ver. */ // @plantilla-quitar(formularios)
  formAnswers: { formName: string; href: string; lines: Array<{ label: string; value: string }> } | null; // @plantilla-quitar(formularios)
  /** Las llamadas vinculadas a esta agenda que quien mira puede ver (vacio si no tiene `calls.view` o no hay ninguna). */ // @plantilla-quitar(llamadas)
  calls: CallSectionRow[]; // @plantilla-quitar(llamadas)
  /** Las ventas que nacieron de esta agenda y que quien mira puede ver (vacío sin `sales.view`). */ // @plantilla-quitar(ventas)
  sales: Array<{ id: string; status: string; finalAmount: number; product: string }>; // @plantilla-quitar(ventas)
  /** «Cargar venta»: solo con `sales.manage`, reunión pasada y con resultado. El asistente abre con el contacto y la agenda resueltos. */ // @plantilla-quitar(ventas)
  saleLoad: { config: WizardConfig; initial: WizardInitial } | null; // @plantilla-quitar(ventas)
}

/**
 * El panel mientras llega el detalle (se pide aparte, `loadBookingDetail`): se
 * abre en el momento con el mismo marco, así el clic responde enseguida.
 */
export function BookingDetailSkeleton({ missing, onClose }: { missing: boolean; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className={SIDE_PANEL_BACKDROP_CLASS} onClick={onClose} aria-hidden />
      <aside role="dialog" aria-label="Detalle de la agenda" aria-busy={!missing} className={SIDE_PANEL_CLASS}>
        <header className="flex items-start gap-2 border-b border-border p-4">
          <div className="min-w-0 flex-1 space-y-2">
            {missing ? <p className="font-semibold">No encontré esa agenda</p> : <div className="h-4 w-40 animate-pulse rounded bg-muted" />}
            {!missing && <div className="h-3 w-56 animate-pulse rounded bg-muted" />}
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex flex-col gap-3 p-4">
          {missing ? (
            <p className="text-sm text-muted-foreground">Puede que se haya borrado o que no tengas acceso a ella.</p>
          ) : (
            Array.from({ length: 6 }, (_, i) => <div key={i} className="h-4 animate-pulse rounded bg-muted" style={{ width: `${90 - i * 8}%` }} />)
          )}
        </div>
      </aside>
    </>
  );
}

/** El boton cuadrado de iconos de las respuestas (WhatsApp, email). */
const ICON_BUTTON = "inline-grid h-6 w-6 shrink-0 place-items-center rounded-md border border-border text-primary-ink hover:bg-accent";
/** Un valor que se toca para elegir otro (categoria, anfitrion): se lee como texto, con una flechita. */
const VALUE_TRIGGER = "-mx-1.5 max-w-full gap-1 px-1.5 py-0.5 text-left hover:bg-muted";

/**
 * Lo que se puede hacer con una respuesta de teléfono o de email: ir al chat de WhatsApp o al email de esa persona en
 * la bandeja (si ya hay uno; con el número de no leídos), abrir el chat de WhatsApp si todavía no hay, o escribirle un
 * email desde el programa de correo. Se decide por el TIPO de la pregunta, nunca por cómo se ve el texto.
 */
function AnswerActions({ answer, booking }: { answer: BookingAnswer; booking: BookingDetailData }) {
  if (answer.kind === "email") {
    if (!/^[^\s@]+@[^\s@]+$/.test(answer.value.trim())) return null;
    // El email de la bandeja es del contacto: solo corresponde al email propio del invitado.
    if (answer.own && booking.emailConversationId) {
      const unread = booking.emailUnread;
      return (
        <Tip content={unread > 0 ? `Abre en la bandeja los emails de este contacto (${unreadText(unread)}).` : "Abre en la bandeja los emails de este contacto."}>
          <Link
            href={`/dashboard/inbox?c=${booking.emailConversationId}`}
            aria-label={unread > 0 ? `Abrir los emails de este contacto, ${unreadText(unread)}` : "Abrir los emails de este contacto"}
            className={`relative ${ICON_BUTTON}`}
          >
            <Mail className="h-3.5 w-3.5" aria-hidden />
            <UnreadBadge count={unread} />
          </Link>
        </Tip>
      );
    }
    return (
      <Tip content="Abre tu programa de correo para escribirle a este email.">
        <a href={`mailto:${answer.value.trim()}`} aria-label={`Escribir un email a ${answer.value}`} className={ICON_BUTTON}>
          <Mail className="h-3.5 w-3.5" aria-hidden />
        </a>
      </Tip>
    );
  }
  if (answer.kind === "phone") {
    // El chat de la bandeja es del contacto: solo corresponde al teléfono propio del invitado, no a otro número que escribió.
    if (answer.own && booking.whatsappConversationId) {
      const unread = booking.whatsappUnread;
      return (
        <Tip content={unread > 0 ? `Abre en la bandeja el chat de WhatsApp con este contacto (${unreadText(unread)}).` : "Abre en la bandeja el chat de WhatsApp con este contacto."}>
          <Link
            href={`/dashboard/inbox?c=${booking.whatsappConversationId}`}
            aria-label={unread > 0 ? `Abrir el chat de WhatsApp, ${unreadText(unread)}` : "Abrir el chat de WhatsApp"}
            className={`relative ${ICON_BUTTON}`}
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden />
            <UnreadBadge count={unread} />
          </Link>
        </Tip>
      );
    }
    const url = getDmLink("whatsapp", answer.value).url;
    if (!url || answer.value.replace(/\D/g, "").length < 7) return null;
    if (answer.own && booking.contactId) return <StartWhatsappButton bookingId={booking.id} />;
    return (
      <Tip content="Abre WhatsApp con este número en otra pestaña.">
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Abrir WhatsApp con este número" className={ICON_BUTTON}>
          <MessageCircle className="h-3.5 w-3.5" aria-hidden />
        </a>
      </Tip>
    );
  }
  return null;
}

/** El texto que reemplaza al botón de guardar: dice qué pasa con lo que se escribió. */
function AutosaveNote({ status, error, onRetry }: { status: AutosaveStatus; error: string | null; onRetry: () => void }) {
  return (
    <p role="status" aria-live="polite" className={`mt-1.5 min-h-4 text-xs ${status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
      {status === "idle" && "Se guarda solo mientras escribís."}
      {(status === "pending" || status === "saving") && "Guardando…"}
      {status === "saved" && "Guardado automáticamente"}
      {status === "error" && (
        <>
          {error ?? "No se pudo guardar."}{" "}
          <button type="button" onClick={onRetry} className="underline">
            Reintentar
          </button>
        </>
      )}
    </p>
  );
}

const OUTCOME_SHORTCUTS: BookingStatus[] = ["no_show", "followup_warm", "followup_cold", "sale", "not_qualified"];

export function BookingDetailPanel({
  booking,
  categories,
  timezone,
  timeFormat,
  canManage,
  canDelete = false,
  canLinkMeta,
  canEditContact,
  canReassign,
  hostOptions,
  onClose,
}: {
  booking: BookingDetailData;
  categories: CategoryRow[];
  timezone: string;
  timeFormat: "12h" | "24h";
  canManage: boolean;
  /** `bookings.delete`: «Eliminar» (va a la Papelera 30 días). */
  canDelete?: boolean;
  /** `settings.general`: vincular, ignorar o quitar el vínculo con Meta. */
  canLinkMeta: boolean;
  /** `contacts.edit`: el nombre del contacto se edita en el lugar (la base repite el permiso y ve si lo puede ver). */
  canEditContact: boolean;
  /** Owner/Admin con alcance total (Agenda v2): solo ellos pueden reasignar. */
  canReassign: boolean;
  /** Quién tiene perfil de agenda, para elegir a quién reasignar. Sin el anfitrión actual. */
  hostOptions: Array<{ userId: string; label: string; hasGoogle: boolean; canRecreate: boolean }>;
  onClose: () => void;
}) {
  // Lo que se abre desde acá vuelve acá (`?volver=`).
  const withReturn = useReturnTo();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [cancelFor, setCancelFor] = useState<BookingStatus | null>(null);
  const [reopenTo, setReopenTo] = useState<BookingStatus | null>(null);
  const [recreateGoogle, setRecreateGoogle] = useState(true);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [saleOpen, setSaleOpen] = useState(false); // @plantilla-quitar(ventas)
  const [newHostId, setNewHostId] = useState("");
  const reassignRef = useRef<HTMLDivElement>(null);
  const [transferAssignment, setTransferAssignment] = useState(true);
  const [reassignMode, setReassignMode] = useState<"keep" | "recreate">("keep");
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState({ notes: booking.internalNotes ?? "", location: booking.locationText ?? "" });
  const isMeet = booking.locationType === "google_meet";
  const savedKind = locationKindOf(booking.locationType);
  // El tipo elegido en el selector de «Dónde». Distinto del guardado = hay un cambio para confirmar.
  // Lo que eligió la persona (null = nada todavía). Cuando el guardado pasa a ser ese, el aviso desaparece solo.
  const [pickedKind, setLocKind] = useState<LocationKind | null>(null);
  const locKind: LocationKind = pickedKind ?? savedKind;
  const [editWhenOpen, setEditWhenOpen] = useState(false);
  // «Dónde» y las notas se guardan solas al dejar de escribir; no hay botón de guardar.
  const autosave = useAutosave({
    value: details,
    initial: { notes: booking.internalNotes ?? "", location: booking.locationText ?? "" },
    equals: (a, b) => a.notes === b.notes && (isMeet || a.location === b.location),
    save: (v) => updateBookingDetails({ bookingId: booking.id, internalNotes: v.notes, ...(isMeet ? {} : { locationText: v.location }) }),
  });
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Con una ventana abierta encima (por ejemplo, «Eliminar»), Esc cierra solo esa ventana.
      if (e.key === "Escape" && !document.querySelector('[role="dialog"][aria-modal="true"]')) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Una reunion recien agendada con Meet: el link lo crea un job unos segundos
  // despues. Se pregunta cada 2 s (hasta 1 minuto) y, cuando cambia, se
  // vuelve a pedir la pagina para ver el link y el estado de Google.
  const waiting = waitingForMeet(booking);
  useEffect(() => {
    if (!waiting) return;
    let alive = true;
    let tries = 0;
    const id = setInterval(async () => {
      tries += 1;
      const result = await getBookingMeetState({ bookingId: booking.id });
      if (!alive) return;
      if (!result.ok || result.data.meetUrl || result.data.syncStatus !== "pending" || tries >= 30) {
        clearInterval(id);
        router.refresh();
      }
    }, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [waiting, booking.id, router]);
  // Al elegir un anfitrión nuevo, el cartel de confirmación puede quedar fuera de la vista: se lo trae.
  useEffect(() => {
    if (reassignOpen) reassignRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [reassignOpen, newHostId]);
  const joinHref = meetJoinHref(booking.meetUrl);
  const attributionSectionsOf = attributionSections(booking.attribution);
  const entryUrl = bestEntryUrl(booking.attribution);

  const now = new Date();
  const group = groupOf(booking.status);
  const pendingOutcome = needsOutcome({ status: booking.status, end_at: booking.endAt }, now);

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setToast(done);
      setMenuOpen(false);
      setCancelFor(null);
      setReopenTo(null);
      setReassignOpen(false);
      router.refresh();
    });
  }

  const setStatus = (status: BookingStatus) => {
    // Una cancelada se reabre con su recuadro: ahí se decide qué pasa con Google.
    if (group === "cancelled") {
      setReopenTo(status);
      setRecreateGoogle(!booking.googleImport);
      setMenuOpen(false);
      return;
    }
    if (groupOf(status) === "cancelled") {
      setCancelFor(status);
      setMenuOpen(false);
      return;
    }
    run(() => changeBookingStatus({ bookingId: booking.id, status }), `Quedó ${statusDef(status).label.toLowerCase()}`);
  };

  return (
    <>
      <div className={SIDE_PANEL_BACKDROP_CLASS} onClick={onClose} aria-hidden />
      <aside role="dialog" aria-label="Detalle de la agenda" className={SIDE_PANEL_CLASS}>
        <header className="flex items-start gap-2 border-b border-border p-4">
          <div className="min-w-0 flex-1">
            {booking.contactId && canEditContact ? (
              // El nombre es el del CONTACTO: se edita acá y se actualiza en toda la ficha (la reserva guarda aparte lo que escribió la persona).
              <InlineField
                contactId={booking.contactId}
                field="display_name"
                value={booking.contactName ?? ""}
                label="Nombre del contacto"
                placeholder="Sin nombre"
                variant="name"
                onSaved={() => router.refresh()}
              />
            ) : (
              <p className="truncate font-semibold">{booking.contactName || "Sin nombre"}</p>
            )}
            <p className="truncate text-xs text-muted-foreground">{booking.title}</p>
          </div>
          <div className="relative">
            <Tip content={group === "cancelled" && canManage ? "Reabrir la reunión" : null}>
              <button
                type="button"
                disabled={!canManage}
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                className="rounded-lg border border-border px-2 py-1 disabled:opacity-60"
              >
                <StatusChip status={booking.status} />
              </button>
            </Tip>
            {menuOpen && (
              <div className="absolute right-0 z-10 mt-1 w-64 rounded-lg border border-border bg-popover p-1 shadow-lg">
                {BOOKING_STATUSES.map((def) => {
                  const verdict = evaluateTransition(booking.status, def.key, { start_at: booking.startAt }, now, { allowReopen: true });
                  const disabled = !verdict.ok;
                  return (
                    <Tip key={def.key} className="flex w-full" side="right" content={disabled && verdict.reason ? TRANSITION_REASON_TEXT[verdict.reason] : null}>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => setStatus(def.key)}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-40 disabled:hover:bg-transparent"
                      >
                        <span aria-hidden className={`h-2 w-2 rounded-full ${statusDotClass(def.key)}`} />
                        {def.label}
                        {def.key === booking.status && <span className="ml-auto text-xs text-muted-foreground">actual</span>}
                      </button>
                    </Tip>
                  );
                })}
              </div>
            )}
          </div>
          {/* Eliminar (Papelera, 30 días): después se cierra el panel, porque la reunión ya no existe. */}
          {canDelete && <DeleteButton entity="booking" id={booking.id} variant="icon" onDeleted={onClose} />}
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 text-sm">
          {error && (
            <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-destructive">
              {error}
            </p>
          )}
          {toast && <p className="rounded-lg border border-border bg-muted p-3 text-muted-foreground">{toast}</p>}

          {cancelFor && (
            <div className="rounded-lg border border-border p-3">
              <p className="font-medium">Cancelar: {statusDef(cancelFor).label}</p>
              <label htmlFor="cancel-reason" className="mt-2 block text-xs text-muted-foreground">
                Motivo (opcional, queda en el historial)
              </label>
              <textarea
                id="cancel-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
              />
              <p className="mt-1 text-xs text-muted-foreground">El evento se borra del calendario y Google avisa al invitado. Si fue un error, se puede reabrir desde el estado.</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => setCancelFor(null)} className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted">
                  Volver
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => cancelBookingAsHost({ bookingId: booking.id, status: cancelFor, reason }), "Agenda cancelada")}
                  className="rounded-lg bg-destructive px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {pending ? "Cancelando…" : "Sí, cancelar"}
                </button>
              </div>
            </div>
          )}

          {reopenTo && (
            <div className="rounded-lg border border-border p-3">
              <p className="font-medium">Reabrir: queda {statusDef(reopenTo).label.toLowerCase()}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                No se repite la confirmación de «agenda creada». Sí se vuelven a programar los recordatorios y el aviso de fin de reunión.
              </p>
              {!booking.googleImport && (
                <label className="mt-2 flex items-start gap-2 text-xs">
                  <input type="checkbox" className="mt-0.5" checked={recreateGoogle} onChange={(e) => setRecreateGoogle(e.target.checked)} />
                  <span>
                    Volver a crear el evento en Google y mandarle la invitación
                    <span className="block text-muted-foreground">
                      Le llega una invitación nueva con otro link de Meet. Apagalo si la reunión ya está en otro calendario.
                    </span>
                  </span>
                </label>
              )}
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => setReopenTo(null)} className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted">
                  Volver
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => reopenBookingAsHost({ bookingId: booking.id, status: reopenTo, recreateGoogle: recreateGoogle && !booking.googleImport }),
                      `Reunión reabierta: quedó ${statusDef(reopenTo).label.toLowerCase()}`,
                    )
                  }
                  className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                >
                  {pending ? "Reabriendo…" : "Reabrir"}
                </button>
              </div>
            </div>
          )}

          {reassignOpen && (
            <div ref={reassignRef} className="rounded-lg border border-border p-3">
              <p className="font-medium">Reasignar anfitrión</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {booking.hostName} → <span className="font-medium text-foreground">{hostOptions.find((h) => h.userId === newHostId)?.label ?? "elegí a quién en «Anfitrión»"}</span>
                {hostOptions.find((h) => h.userId === newHostId)?.hasGoogle === false && " (sin Google Calendar conectado)"}
              </p>
              <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={transferAssignment} onChange={(e) => setTransferAssignment(e.target.checked)} />
                También pasarle los leads asignados (si el closer o el setter era {booking.hostName})
              </label>
              {booking.hasGoogleEvent ? (
                (() => {
                  const target = hostOptions.find((h) => h.userId === newHostId);
                  const canRecreate = target?.canRecreate ?? false;
                  const mode = canRecreate ? reassignMode : "keep";
                  return (
                    <fieldset className="mt-2 flex flex-col gap-2 text-xs">
                      <legend className="sr-only">Qué pasa con la reunión en Google</legend>
                      <label className="flex items-start gap-2">
                        <input type="radio" name="reassign-mode" className="mt-0.5" checked={mode === "keep"} onChange={() => setReassignMode("keep")} />
                        <span>
                          <span className="font-medium text-foreground">Mantener la misma reunión</span>
                          <span className="block text-muted-foreground">El invitado no se entera: sigue con el mismo link de Meet. La nueva persona aparece confirmada en su calendario.</span>
                        </span>
                      </label>
                      <label className={`flex items-start gap-2 ${canRecreate ? "" : "opacity-60"}`}>
                        <input type="radio" name="reassign-mode" className="mt-0.5" disabled={!canRecreate} checked={mode === "recreate"} onChange={() => setReassignMode("recreate")} />
                        <span>
                          <span className="font-medium text-foreground">Crear una nueva en el calendario de {target?.label ?? "la nueva persona"}</span>
                          <span className="block text-muted-foreground">
                            {canRecreate
                              ? `Se crea igual, con un link de ${isMeet ? "Meet" : "invitación"} nuevo a su nombre. Google le manda al invitado la cancelación de la anterior y la invitación nueva. Los recordatorios usan el link nuevo.`
                              : "No se puede: esa persona no tiene un Google Calendar conectado donde crearla."}
                          </span>
                        </span>
                      </label>
                    </fieldset>
                  );
                })()
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">
                  El invitado no se entera. Esta reunión no tiene evento en Google Calendar, así que allá no hay nada que cambiar.
                </p>
              )}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReassignOpen(false);
                    setNewHostId("");
                  }}
                  className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted"
                >
                  Volver
                </button>
                <button
                  type="button"
                  disabled={pending || !newHostId}
                  onClick={() => {
                    const recreate = booking.hasGoogleEvent && reassignMode === "recreate" && hostOptions.find((h) => h.userId === newHostId)?.canRecreate === true;
                    run(
                      () => reassignBookingHostAsHost({ bookingId: booking.id, newHostUserId: newHostId, transferAssignment, mode: recreate ? "recreate" : "keep" }),
                      recreate ? "Agenda reasignada: se está creando la reunión nueva" : "Agenda reasignada",
                    );
                  }}
                  className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                >
                  {pending ? "Reasignando…" : "Reasignar"}
                </button>
              </div>
            </div>
          )}

          {pendingOutcome && canManage && !cancelFor && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
              <p className="font-medium">La llamada ya pasó. ¿Cómo resultó?</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {OUTCOME_SHORTCUTS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    disabled={pending}
                    onClick={() => setStatus(key)}
                    className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs hover:bg-muted disabled:opacity-60"
                  >
                    {statusDef(key).label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
            <dt className="text-muted-foreground">Cuándo</dt>
            <dd>
              <span className="tabular-nums">{capitalize(formatDateTimeWithZone(booking.startAt, timezone, timeFormat))}</span>
              <span className="block text-xs text-muted-foreground">Hora del invitado: {formatDateTimeWithZone(booking.startAt, booking.inviteeTimezone, timeFormat)}</span>
              {canManage && canEditWhen(booking.status) && (
                <button
                  type="button"
                  onClick={() => setEditWhenOpen(true)}
                  className="mt-1 rounded-lg border border-border px-2 py-1 text-xs hover:bg-muted"
                >
                  Cambiar fecha y hora
                </button>
              )}
            </dd>
            <dt className="text-muted-foreground">Categoría</dt>
            <dd>
              {canManage && categories.length > 0 ? (
                // El nombre de la categoría ES el desplegable: un clic y se elige otra.
                <PortalMenu
                  label="Corregir la categoría"
                  title="Corregir la categoría"
                  disabled={pending}
                  width={290}
                  triggerClassName={VALUE_TRIGGER}
                  trigger={
                    <>
                      <span className="min-w-0 truncate">{booking.categoryLabel || "Sin categoría"}</span>
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    </>
                  }
                >
                  {categoryTree(categories).map(({ area, types }) => (
                    <Fragment key={area.id}>
                      <PortalMenuLabel>{area.name}</PortalMenuLabel>
                      <PortalMenuItem selected={booking.categoryId === area.id} onSelect={() => run(() => fixBookingCategory({ bookingId: booking.id, categoryId: area.id }), "Categoría corregida")}>
                        <span className="truncate">{area.name} (solo el área)</span>
                      </PortalMenuItem>
                      {types.map((type) => (
                        <PortalMenuItem
                          key={type.id}
                          selected={booking.categoryId === type.id}
                          onSelect={() => run(() => fixBookingCategory({ bookingId: booking.id, categoryId: type.id }), "Categoría corregida")}
                        >
                          <span className="truncate pl-3">{type.name}</span>
                        </PortalMenuItem>
                      ))}
                    </Fragment>
                  ))}
                </PortalMenu>
              ) : (
                booking.categoryLabel || "—"
              )}
            </dd>
            <dt className="text-muted-foreground">Anfitrión</dt>
            <dd>
              {canReassign && isActive(booking.status) && hostOptions.length > 0 ? (
                // Igual que la categoría: el nombre es el desplegable. Elegir a alguien abre el cartel para confirmar (el cambio toca Google Calendar).
                <PortalMenu
                  label="Reasignar el anfitrión"
                  title="Reasignar el anfitrión"
                  disabled={pending}
                  width={290}
                  triggerClassName={VALUE_TRIGGER}
                  trigger={
                    <>
                      <span className="min-w-0 truncate">{booking.hostName}</span>
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    </>
                  }
                >
                  <PortalMenuLabel>Reasignar a…</PortalMenuLabel>
                  {hostOptions.map((h) => (
                    <PortalMenuItem
                      key={h.userId}
                      selected={reassignOpen && newHostId === h.userId}
                      onSelect={() => {
                        setNewHostId(h.userId);
                        setReassignOpen(true);
                      }}
                    >
                      <span className="truncate">{h.label}</span>
                      {!h.hasGoogle && <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">sin Google</span>}
                    </PortalMenuItem>
                  ))}
                </PortalMenu>
              ) : (
                booking.hostName
              )}
              {booking.assignmentReason && (
                <span className="mt-0.5 block text-xs text-muted-foreground">Repartida por el rotatorio · {booking.assignmentReason}</span>
              )}
            </dd>
            <dt className="text-muted-foreground">Dónde</dt>
            <dd>
              {booking.locationType === "google_meet" ? (
                joinHref ? (
                  <a href={joinHref} target="_blank" rel="noopener noreferrer" className="break-all text-primary-ink underline">
                    {joinHref.replace(/^https:\/\//, "")}
                  </a>
                ) : waiting ? (
                  "Creando el Meet…"
                ) : (
                  "Google Meet (todavía sin link)"
                )
              ) : (
                booking.locationText || "A confirmar"
              )}
            </dd>
            <dt className="text-muted-foreground">Origen</dt>
            <dd>
              {booking.origin}
              {booking.googleImport && <span className="ml-1 text-xs text-muted-foreground">· Importada de Google</span>}
              {booking.googleImport && !booking.googleImport.organizerSelf && (
                <span className="mt-0.5 block text-xs text-amber-700 dark:text-amber-300">La organiza otra persona en Google: si la movés o cancelás acá, en Google no cambia.</span>
              )}
            </dd>
            <dt className="text-muted-foreground">Google Calendar</dt>
            <dd>
              {booking.syncStatus === "synced" && "Sincronizado"}
              {booking.syncStatus === "pending" && "Sincronizando…"}
              {booking.syncStatus === "not_applicable" && "Sin calendario conectado"}
              {booking.syncStatus === "failed" && (
                <span className="flex flex-col gap-1">
                  <span className="text-destructive">No se pudo sincronizar{booking.syncError ? `: ${booking.syncError}` : ""}</span>
                  {canManage && (
                    <Tip content="Vuelve a intentar copiar esta reunión a Google Calendar." className="self-start">
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => run(() => retryBookingSync({ bookingId: booking.id }), "Lo vuelvo a intentar")}
                        className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-muted"
                      >
                        Reintentar sincronización
                      </button>
                    </Tip>
                  )}
                </span>
              )}
            </dd>
          </dl>

          <div className="flex flex-wrap gap-2">
            {joinHref && isActive(booking.status) && (
              <Tip content="Abre la videollamada de Google Meet de esta reunión en una pestaña nueva.">
                <a
                  href={joinHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90"
                >
                  <Video className="h-3.5 w-3.5" aria-hidden />
                  Unirse a Meet
                </a>
              </Tip>
            )}
            <Tip content="Abre la ficha del contacto: sus datos, notas, conversaciones e historial.">
              <Link href={withReturn(`/dashboard/contacts/${booking.contactId}`)} className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted">
                Ver contacto
              </Link>
            </Tip>
            <Tip content="Copia el link con el que el invitado puede cambiar el horario o cancelar por su cuenta. Pegalo en un mensaje para mandárselo.">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(booking.rescheduleUrl);
                  setToast("Link para reagendar copiado");
                }}
                className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted"
              >
                Copiar link de reagendar
              </button>
            </Tip>
            {joinHref && (
              <Tip content="Copia el link de la videollamada de Google Meet para mandárselo al invitado (por WhatsApp, por ejemplo).">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(joinHref);
                    setToast("Link de Meet copiado");
                  }}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted"
                >
                  Copiar Meet
                </button>
              </Tip>
            )}
            {canManage && isActive(booking.status) && (
              <Tip
                content={
                  booking.slotReleasedAt
                    ? "Vuelve a bloquear este horario: ya no se va a poder agendar a otro lead encima de esta reunión."
                    : "Deja este horario libre para que otro lead pueda agendar a la misma hora. La reunión no se cancela ni cambia de estado."
                }
              >
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    booking.slotReleasedAt
                      ? run(() => occupyBookingSlotAsHost({ bookingId: booking.id }), "El espacio vuelve a estar ocupado")
                      : run(() => releaseBookingSlotAsHost({ bookingId: booking.id }), "El espacio quedó libre para otra agenda")
                  }
                  className="rounded-lg border border-dashed border-violet-400 px-3 py-1.5 text-xs text-violet-600 hover:bg-violet-500/10 disabled:opacity-60 dark:text-violet-300"
                >
                  {booking.slotReleasedAt ? "Volver a ocupar el espacio" : "Liberar espacio"}
                </button>
              </Tip>
            )}
          </div>
          {booking.slotReleasedAt && (
            <p className="text-xs text-muted-foreground">
              <SlotReleasedChip /> desde el {formatDateTimeWithZone(booking.slotReleasedAt, timezone, timeFormat)}: otro lead puede agendar este mismo horario.
            </p>
          )}

          {booking.responses.length > 0 && (
            <section className="rounded-lg border border-border p-3">
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Respuestas al agendar</h3>
              <dl className="flex flex-col gap-1.5">
                {booking.responses.map((r) => (
                  <div key={r.label}>
                    <dt className="text-xs font-medium">{r.label}</dt>
                    <dd className="flex items-start gap-2 text-muted-foreground">
                      <span className="min-w-0 flex-1 break-words">{r.value}</span>
                      <AnswerActions answer={r} booking={booking} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* @plantilla-desde(formularios) */}
          {booking.formAnswers && (
            <section className="rounded-lg border border-border p-3">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h3 className="min-w-0 truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">Formulario «{booking.formAnswers.formName}»</h3>
                <Link href={booking.formAnswers.href} className="shrink-0 text-xs text-primary-ink hover:underline">
                  Ver respuesta
                </Link>
              </div>
              <dl className="flex flex-col gap-1.5">
                {booking.formAnswers.lines.map((r, i) => (
                  <div key={`${i}-${r.label}`}>
                    <dt className="text-xs font-medium">{r.label}</dt>
                    <dd className="whitespace-pre-line break-words text-muted-foreground">{r.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {/* @plantilla-hasta(formularios) */}

          {canManage && (
            <section className="rounded-lg border border-border p-3">
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Ubicación y notas</h3>
              {canEditLocation(booking.status) ? (
                <>
                  <p className="text-xs text-muted-foreground" id="bk-location-kind">
                    Dónde
                  </p>
                  <div role="radiogroup" aria-labelledby="bk-location-kind" className="mb-2 mt-1 flex w-fit rounded-lg border border-border p-0.5 text-xs">
                    {(
                      [
                        { kind: "google_meet", label: "Google Meet" },
                        { kind: "manual", label: "Otro link o lugar" },
                      ] as const
                    ).map((opt) => {
                      const disabled = pending || (opt.kind === "google_meet" && !booking.meetAvailable);
                      const button = (
                        <button
                          key={opt.kind}
                          type="button"
                          role="radio"
                          aria-checked={locKind === opt.kind}
                          disabled={disabled}
                          onClick={() => setLocKind(opt.kind)}
                          className={`rounded-md px-2.5 py-1 disabled:opacity-50 ${locKind === opt.kind ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                        >
                          {opt.label}
                        </button>
                      );
                      return opt.kind === "google_meet" && !booking.meetAvailable ? (
                        <Tip key={opt.kind} content="Para usar Google Meet, quien atiende tiene que tener Google Calendar conectado con un calendario donde pueda crear eventos.">
                          <span>{button}</span>
                        </Tip>
                      ) : (
                        button
                      );
                    })}
                  </div>
                  {locKind === "manual" && (
                    <>
                      <label htmlFor="bk-location" className="sr-only">
                        Link o lugar
                      </label>
                      <input
                        id="bk-location"
                        value={details.location}
                        placeholder="Un link de Zoom, una dirección…"
                        maxLength={500}
                        onChange={(e) => setDetails((d) => ({ ...d, location: e.target.value }))}
                        onBlur={() => {
                          if (savedKind === "manual") void autosave.flush();
                        }}
                        className="mb-2 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                      />
                    </>
                  )}
                  {locKind !== savedKind && (
                    <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs">
                      <p>
                        {locKind === "manual"
                          ? booking.hasGoogleEvent
                            ? "El Meet actual deja de funcionar: se le saca al evento de Google y queda este link o lugar. Si ya le mandaste el Meet a alguien, avisale. Google le manda el cambio al invitado."
                            : "La reunión deja de tener Google Meet y queda este link o lugar."
                          : booking.hasGoogleEvent
                            ? "Google va a crear un Meet nuevo para esta reunión y le manda el cambio al invitado. El link aparece acá en unos segundos."
                            : "Google va a crear el evento con un Meet nuevo. El link aparece acá en unos segundos."}
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() =>
                            run(
                              () => updateBookingLocation({ bookingId: booking.id, kind: locKind, text: locKind === "manual" ? details.location : null }),
                              locKind === "manual" ? "Ubicación cambiada" : "Pidiendo el Meet a Google",
                            )
                          }
                          className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground disabled:opacity-60"
                        >
                          {locKind === "manual" ? "Guardar ubicación" : "Usar Google Meet"}
                        </button>
                        <button type="button" disabled={pending} onClick={() => setLocKind(null)} className="rounded-lg border border-border px-3 py-1.5 hover:bg-muted">
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                !isMeet && <p className="mb-2 text-xs text-muted-foreground">Dónde: {booking.locationText || "A confirmar"}</p>
              )}
              <label htmlFor="bk-notes" className="text-xs text-muted-foreground">
                Notas internas (solo las ve el equipo)
              </label>
              {/* La caja crece con el texto. */}
              <AutoTextarea
                id="bk-notes"
                value={details.notes}
                onChange={(e) => setDetails((d) => ({ ...d, notes: e.target.value }))}
                onBlur={() => void autosave.flush()}
                minRows={3}
                className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
              />
              <AutosaveNote status={autosave.status} error={autosave.error} onRetry={() => void autosave.flush()} />
            </section>
          )}

          <section className="rounded-lg border border-border p-3">
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Atribución</h3>
            <div className="mb-3 rounded-md border border-border p-2.5">
              <LastClicksBlock touches={booking.lastTouches} contactId={booking.contactId} />
            </div>
            <div className="mb-3 rounded-md border border-border p-2.5">
              <h4 className="mb-1 text-xs font-medium text-muted-foreground">Vínculo con Meta</h4>
              <MetaMatchControl
                link={booking.metaLink}
                target={booking.metaLink?.touchId ? { touchId: booking.metaLink.touchId } : { bookingId: booking.id }}
                canManage={canLinkMeta}
              />
            </div>
            {attributionSectionsOf.length > 0 || entryUrl ? (
              <div className="flex flex-col gap-3">
                {attributionSectionsOf.map((section) => (
                  <div key={section.title}>
                    <h4 className="mb-1 text-xs font-medium text-muted-foreground">{section.title}</h4>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                      {section.items.map((item) => (
                        <div key={item.key} className="contents">
                          <dt className="text-muted-foreground">{item.label}</dt>
                          <Tip asChild content={item.value}>
                            <dd className="min-w-0 truncate">{item.value}</dd>
                          </Tip>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
                {entryUrl && <EntryUrlBlock url={entryUrl} />}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Sin datos de atribución ({booking.origin === "A mano" || booking.origin === "Agente de IA" ? "agendada a mano o por el agente" : "no llegó ningún UTM"}).
              </p>
            )}
          </section>

          {/* @plantilla-desde(llamadas) */}
          {booking.calls.length > 0 && (
            <section className="rounded-lg border border-border p-3">
              <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {booking.calls.length === 1 ? "Ver la llamada" : "Llamadas de esta reunión"}
              </h3>
              <CallSectionList rows={booking.calls} timeZone={timezone} compact />
            </section>
          )}
          {/* @plantilla-hasta(llamadas) */}

          {/* @plantilla-desde(ventas) */}
          {(booking.sales.length > 0 || booking.saleLoad) && (
            <section className="rounded-lg border border-border p-3">
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Ventas</h3>
              {booking.sales.length === 0 ? (
                <p className="text-xs text-muted-foreground">Sin venta.</p>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {booking.sales.map((s) => (
                    <li key={s.id}>
                      <Link href={withReturn(`/dashboard/ventas/${s.id}`)} className="flex flex-wrap items-center gap-2 py-1.5 hover:underline">
                        <span className="min-w-0 flex-1 truncate font-medium">{s.product}</span>
                        <span className="tabular-nums text-xs">{formatMoney(s.finalAmount)}</span>
                        <SaleStatusChip status={s.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {booking.saleLoad && (
                <button type="button" onClick={() => setSaleOpen(true)} className="mt-2 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-muted">
                  Cargar venta
                </button>
              )}
            </section>
          )}
          {/* @plantilla-hasta(ventas) */}

          <section className="rounded-lg border border-border p-3">
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Historial</h3>
            <ul className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              {booking.history.length === 0 && <li>Todavía no hay nada.</li>}
              {booking.history.map((h) => (
                <li key={h.id}>
                  <span className="tabular-nums">{formatDateTimeWithZone(h.at, timezone, timeFormat)}</span> · {h.text}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </aside>
      {editWhenOpen && (
        <EditWhenDialog
          booking={{ id: booking.id, startAt: booking.startAt, inviteeTimezone: booking.inviteeTimezone, syncStatus: booking.syncStatus, contactName: booking.contactName, title: booking.title }}
          timezone={timezone}
          timeFormat={timeFormat}
          onClose={() => setEditWhenOpen(false)}
          onDone={(message) => {
            setEditWhenOpen(false);
            setToast(message);
          }}
        />
      )}
      {/* @plantilla-desde(ventas) */}
      {saleOpen && booking.saleLoad && <SaleWizard config={booking.saleLoad.config} initial={booking.saleLoad.initial} onClose={() => setSaleOpen(false)} />}
      {/* @plantilla-hasta(ventas) */}
    </>
  );
}
