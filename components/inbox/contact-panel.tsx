"use client";

import { useState, useEffect, useTransition, type ReactNode } from "react";
import { EmailStatusBadge } from "@/components/contacts/email-status-badge";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X, Brain, Loader2, ShieldOff, ExternalLink, Merge } from "lucide-react";
import { MergeContactDialog } from "@/components/contacts/merge-contact-dialog";
import { ContactAvatar } from "@/components/contacts/contact-avatar";
import { ContactTasks } from "@/components/tasks/contact-tasks"; // @plantilla-quitar(tareas)
import { ContactTasksLoader } from "@/components/tasks/contact-tasks-loader"; // @plantilla-quitar(tareas)
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { PlatformIcon } from "@/components/platform-icon";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AssignmentFields } from "@/components/contacts/assignment-fields";
import { StatusFields } from "@/components/contacts/status-fields";
import { InterestFields } from "@/components/contacts/interest-fields";
import { loadInterestCatalog } from "@/lib/contacts/interest-load";
import type { InterestCatalog } from "@/lib/contacts/interest";
import { parseStatusSettings, type ContactStatusSettings } from "@/lib/contacts/statuses";
import { parseQualificationSettings, type QualificationSettings } from "@/lib/contacts/qualification";
import { QualificationField } from "@/components/contacts/qualification-field";
import { QualificationBadge } from "@/components/contacts/qualification-badge";
import { FollowupField } from "@/components/contacts/followup-field";
import { NotesSection } from "@/components/contacts/notes-section";
import { TagsEditor, type TagOption } from "@/components/contacts/tags-editor";
import { QuickTagActions } from "@/components/contacts/quick-tag-actions";
import { TemperatureBadge, ActionError } from "@/components/contacts/ui";
import { InlineField } from "@/components/contacts/inline-field";
import { MarkBadge } from "@/components/contacts/mark-badge";
import { MarkSection } from "@/components/contacts/mark-section";
import { contactMarks } from "@/lib/inbox/marks";
import { contactFieldHref } from "@/lib/contacts/data-groups";
import type { ContactFieldKey } from "@/lib/contacts/fields";
import { setDoNotContact, updateContact } from "@/lib/actions/contacts";
import { LEAD_TEMPERATURES, LEAD_TEMPERATURE_LABELS } from "@/lib/contacts/fields";
import { buildAttributionView } from "@/lib/contacts/attribution-view";
import { channelIdentity, platformHandles, whatsappLidOf } from "@/lib/contacts/links";
import { platformLabel } from "@/lib/platforms";
import { accountToShow, type InboxAccountsInfo } from "@/lib/inbox/accounts";
import { useViewerTimezone } from "@/components/dashboard-chrome";
import type { Database, LeadTemperature, Platform } from "@/lib/types/database";
import { Tip } from "@/components/ui/tooltip";
import { useReturnTo } from "@/components/ui/return-link";

/**
 * El panel del contacto en la bandeja (Bloque 2c, §8).
 *
 * Es el panel que se mira mientras se decide si una respuesta del agente se
 * aprueba. El orden va de lo que mas decide a lo que menos:
 *
 *   1. Identidad, con la temperatura como pill.
 *   2. Estado del lead: temperatura, proximo seguimiento, setter y vendedor.
 *   3. Memoria del agente: lo unico que pone al dia sobre un contacto en cinco
 *      segundos. Con cientos de conversaciones abiertas, leer el hilo entero
 *      antes de aprobar no es viable.
 *   4. Etiquetas.  5. Notas.  6. Todos los canales.  7. Actividad.
 *   8. No contactar, al final y separado: pausa las secuencias del contacto y
 *      no puede estar a un clic de cambiar una etiqueta.
 *
 * Todo lo editable escribe por las Server Actions del CRM con el cliente del
 * usuario (RLS = scope de leads) y queda en audit_log con quien lo cambio. Los
 * datos se cargan en el navegador; despues de cada cambio se recargan.
 */

type Contact = Database["public"]["Tables"]["contacts"]["Row"];

interface ContactDetails {
  contact: Contact;
  /** Las listas de estados del workspace (00245). */
  statusSettings: ContactStatusSettings;
  qualificationSettings: QualificationSettings;
  /** Los productos, para el producto de interes (00246). */
  interestCatalog: InterestCatalog;
  tagIds: string[];
  channels: { platform: Platform; username: string | null; senderId: string | null; channelId: string | null }[];
}

function formatDate(dateStr: string | null, timeZone: string): string {
  if (!dateStr) return "Nunca";
  return new Date(dateStr).toLocaleString("es-AR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone });
}

function PanelSection({ title, children, icon }: { title: string; children: ReactNode; icon?: ReactNode }) {
  return (
    <section className="space-y-2 border-b border-border p-4">
      <h4 className="flex items-center gap-1.5 text-xs font-medium uppercase text-muted-foreground">
        {icon}
        {title}
      </h4>
      {children}
    </section>
  );
}

export function ContactPanel({
  contactId,
  workspaceId,
  onClose,
  members = [],
  allTags = [],
  currentUserId = "",
  isAdmin = false,
  canEdit = false,
  canAssign = false,
  canMerge = false,
  accounts,
  refreshKey = 0,
}: {
  contactId: string | null;
  workspaceId: string;
  onClose: () => void;
  members?: { userId: string; label: string }[];
  allTags?: TagOption[];
  currentUserId?: string;
  isAdmin?: boolean;
  /** `contacts.edit`: el nombre y los datos se editan en el lugar (el servidor lo repite). */
  canEdit?: boolean;
  /** `contacts.assign`: el selector de setter y vendedor de «Estado del lead» abre su menú (sin la clave, solo la foto). */
  canAssign?: boolean;
  /** `contacts.merge`: «Unir con otro contacto» en «Canales». */
  canMerge?: boolean;
  /** Las cuentas por canal: "Canales" dice por cual cuenta nuestra se habla cuando una red tiene varias. */
  accounts?: InboxAccountsInfo;
  /** Cambia cuando algo de afuera del panel editó el contacto (guardar un dato desde un mensaje): vuelve a leer. */
  refreshKey?: number;
}) {
  // Lo que se abre desde acá vuelve acá (`?volver=`).
  const withReturn = useReturnTo();
  const [loadedDetails, setDetails] = useState<ContactDetails | null>(null);
  const [loading, setLoading] = useState(false);
  // Cargar y no encontrar no son lo mismo que fallar. Sin esto, un error de
  // red o una sesion que todavia no termino de levantar se le mostraban a la
  // persona como "este contacto no existe", que es mentira y ademas asusta.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = () => setAttempt((n) => n + 1);

  useEffect(() => {
    if (!contactId) return;

    async function loadContact() {
      // Solo la primera carga muestra el spinner: recargar despues de guardar
      // no tiene que hacer parpadear todo el panel.
      if (!loadedDetails || loadedDetails.contact.id !== contactId) setLoading(true);
      setFailed(false);
      const supabase = createClient();

      // Esperar a que la sesion termine de levantarse desde las cookies. Sin
      // esto, abrir la bandeja con ?c= en la URL monta el panel en el primer
      // render, las consultas salen como anonimo, la RLS las corta y el panel
      // dice que el contacto no existe.
      await supabase.auth.getSession();

      const [contactRes, tagsRes, channelsRes, settingsRes, interestCatalog] = await Promise.all([
        supabase.from("contacts").select("*").eq("id", contactId!).single(),
        supabase.from("contact_tags").select("tag_id").eq("contact_id", contactId!),
        supabase.from("contact_channels").select("platform_username, platform_sender_id, channel_id, channels(platform)").eq("contact_id", contactId!),
        // Las listas de estados no son un secreto: cualquier miembro ve su workspace.
        supabase.from("workspaces").select("contact_status_settings, qualification_settings").eq("id", workspaceId).maybeSingle(),
        loadInterestCatalog(supabase, workspaceId),
      ]);

      if (contactRes.error && !contactRes.data) {
        console.error("[inbox] no pude cargar el contacto:", contactRes.error.message);
        setFailed(true);
        setDetails(null);
      }

      if (contactRes.data) {
        setDetails({
          contact: contactRes.data,
          statusSettings: parseStatusSettings((settingsRes.data as { contact_status_settings?: unknown } | null)?.contact_status_settings),
          qualificationSettings: parseQualificationSettings(
            (settingsRes.data as { qualification_settings?: unknown } | null)?.qualification_settings,
          ),
          interestCatalog,
          tagIds: (tagsRes.data ?? []).map((t) => t.tag_id),
          channels: (channelsRes.data ?? []).map((cc) => ({
            platform: (cc.channels as unknown as { platform: Platform }).platform,
            username: cc.platform_username,
            senderId: cc.platform_sender_id,
            channelId: cc.channel_id,
          })),
        });
      }

      setLoading(false);
    }

    loadContact();
    // loadedDetails no va en las dependencias: solo decide si mostrar el spinner.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contactId, workspaceId, attempt, refreshKey]);

  if (!contactId) return null;

  const details = loadedDetails?.contact.id === contactId ? loadedDetails : null;

  return (
    <div className="flex h-full w-full flex-col border-l border-border bg-background md:w-80 3xl:w-96">
      <div className="flex h-14 items-center justify-between border-b border-border px-4">
        <h3 className="text-sm font-semibold">Datos del contacto</h3>
        <div className="flex items-center gap-1">
          {details && (
            <Tip asChild content="Abrir la ficha completa">
              <Link
                href={withReturn(`/dashboard/contacts/${details.contact.id}`)}
                aria-label="Abrir la ficha completa"
                className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
            </Tip>
          )}
          <button
            onClick={onClose}
            aria-label="Cerrar el panel"
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-disabled-foreground border-t-transparent" />
        </div>
      ) : details ? (
        // @plantilla-desde(tareas)
        <ContactTasksLoader contactId={details.contact.id} contactName={details.contact.display_name}>
        {/* @plantilla-hasta(tareas) */}
        <div className="flex-1 overflow-y-auto">
          <Identity details={details} canEdit={canEdit} onSaved={reload} />

          <BasicData
            contact={details.contact}
            canEdit={canEdit}
            onSaved={reload}
            whatsappLid={whatsappLidOf(details.channels)}
          />

          <PanelSection title="Estado del lead">
            <StatusFields
              contactId={details.contact.id}
              settings={details.statusSettings}
              values={details.contact}
              canEdit
              onSaved={reload}
              assignment={{
                members,
                setterId: details.contact.setter_id,
                vendedorId: details.contact.vendedor_id,
                currentUserId,
                isAdmin,
                canAssign,
              }}
            />
            <div>
              <p className="mb-1.5 text-xs text-muted-foreground">Calificación</p>
              <QualificationField
                contactId={details.contact.id}
                level={details.contact.qualification_level}
                settings={details.qualificationSettings}
                onSaved={reload}
              />
            </div>
            <InterestFields
              contactId={details.contact.id}
              catalog={details.interestCatalog}
              productId={details.contact.interest_product_id}
              variantId={details.contact.interest_variant_id}
              canEdit
              onSaved={reload}
            />
            <TemperatureSelect contactId={details.contact.id} value={details.contact.lead_temperature} onSaved={reload} />
            <FollowupField contactId={details.contact.id} value={details.contact.next_followup_date} onSaved={reload} />
            <AssignmentFields
              contactId={details.contact.id}
              members={members}
              setterId={details.contact.setter_id}
              vendedorId={details.contact.vendedor_id}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              onSaved={reload}
            />
          </PanelSection>

          <PanelSection title="Etiquetas">
            <TagsEditor contactId={details.contact.id} allTags={allTags} assignedIds={details.tagIds} onSaved={reload} />
          </PanelSection>

          <div className="border-b border-border p-4 [&>section]:space-y-2">
            <NotesSection key={details.contact.id} contactId={details.contact.id} notes={details.contact.notes} onSaved={reload} />
          </div>

          {/* Bloque 2d-A: las etiquetas con efecto sobre el agente, a un clic. */}
          {allTags.some((t) => t.disablesAgent || t.assignsTo) && (
            <PanelSection title="Acciones rápidas">
              <QuickTagActions
                contactId={details.contact.id}
                allTags={allTags}
                assignedIds={details.tagIds}
                memberNames={Object.fromEntries(members.map((m) => [m.userId, m.label]))}
                onSaved={reload}
              />
            </PanelSection>
          )}

          {/* @plantilla-desde(tareas) */}
          <ContactTasks wrap={(body) => <PanelSection title="Tareas">{body}</PanelSection>} />
          {/* @plantilla-hasta(tareas) */}

          <AgentMemory contact={details.contact} />

          <Channels details={details} accounts={accounts} canMerge={canMerge} onMerged={reload} />

          <Activity contact={details.contact} />

          {/* Conocido (00256) y Cliente (00268): marcas propias del contacto. */}
          <div className="mt-6 space-y-5 border-t border-border p-4">
            {(["customer", "known"] as const).map((mark) => {
              const c = details.contact;
              const by = mark === "known" ? c.known_marked_by : c.customer_marked_by;
              return (
                <MarkSection
                  key={mark}
                  mark={mark}
                  contactId={c.id}
                  marked={mark === "known" ? c.is_known : c.is_customer}
                  markedBy={by}
                  markedByName={members.find((m) => m.userId === by)?.label ?? null}
                  markedAt={mark === "known" ? c.known_marked_at : c.customer_marked_at}
                  source={mark === "customer" ? c.customer_source : null}
                  currentUserId={currentUserId}
                  canEdit={canEdit}
                  canDeleteContacts={isAdmin}
                  onSaved={reload}
                />
              );
            })}
          </div>

          <DoNotContact contact={details.contact} isAdmin={isAdmin} onSaved={reload} />
        </div>
        {/* @plantilla-desde(tareas) */}
        </ContactTasksLoader>
        // @plantilla-hasta(tareas)
      ) : failed ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
          <p className="text-sm text-muted-foreground">No pude cargar los datos del contacto.</p>
          <button onClick={reload} className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent">
            Reintentar
          </button>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">No encontré ese contacto</div>
      )}
    </div>
  );
}

function Identity({ details, canEdit, onSaved }: { details: ContactDetails; canEdit: boolean; onSaved: () => void }) {
  const c = details.contact;
  // F17: contacts.instagram_username es la fuente, y si falta, SOLO el canal
  // cuya platform es "instagram". Antes find(ch => ch.username) no filtraba
  // por plataforma, asi que un contacto solo de WhatsApp mostraba "@<telefono>".
  const { instagramUsername, instagramUrl } = platformHandles(c, details.channels);
  return (
    <div className="flex flex-col items-center border-b border-border p-5">
      <ContactAvatar avatarUrl={c.avatar_url} displayName={c.display_name} size="lg" />
      <div className="mt-3 flex max-w-full justify-center">
        <InlineField
          key={c.id}
          contactId={c.id}
          field="display_name"
          value={c.display_name ?? ""}
          label="Nombre"
          placeholder="Sin nombre"
          variant="name"
          canEdit={canEdit}
          onSaved={onSaved}
        />
      </div>
      {instagramUsername && (
        <a
          href={instagramUrl ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-0.5 text-xs text-primary-ink hover:underline"
        >
          @{instagramUsername}
        </a>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
        <QualificationBadge settings={details.qualificationSettings} level={c.qualification_level} />
        <TemperatureBadge value={c.lead_temperature} />
        {/* `is_subscribed` es solo de las difusiones por chat: "Suscripto/Dado de baja" se confundia con la baja de
            los emails (que es el estado de email, abajo). */}
        <Tip asChild content="Recibe difusiones por chat">
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[10px] font-medium",
              c.is_subscribed ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground",
            )}
          >
            {c.is_subscribed ? "Difusiones: sí" : "Sin difusiones"}
          </span>
        </Tip>
        {(c.email || c.secondary_email) && c.email_status && c.email_status !== "subscribed" && (
          <EmailStatusBadge status={c.email_status} at={c.email_status_at} source={c.email_status_source} className="px-2.5 text-[10px]" />
        )}
        {c.do_not_contact && (
          <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300">
            No contactar
          </span>
        )}
        {contactMarks(c).map((mark) => (
          <MarkBadge key={mark} mark={mark} size="xs" />
        ))}
      </div>
    </div>
  );
}

function TemperatureSelect({ contactId, value, onSaved }: { contactId: string; value: LeadTemperature | null; onSaved: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <label htmlFor="panel-temperature" className="mb-1 flex items-center gap-2 text-xs font-medium text-muted-foreground">
        Temperatura
        {pending && <Loader2 className="h-3 w-3 animate-spin" />}
      </label>
      <select
        id="panel-temperature"
        value={value ?? ""}
        disabled={pending}
        onChange={(e) =>
          start(async () => {
            const result = await updateContact(contactId, { lead_temperature: e.target.value });
            if (!result.ok) return setError(result.error);
            setError(null);
            onSaved();
          })
        }
        className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
      >
        <option value="">Sin definir</option>
        {LEAD_TEMPERATURES.map((t) => (
          <option key={t} value={t}>
            {LEAD_TEMPERATURE_LABELS[t]}
          </option>
        ))}
      </select>
      <ActionError message={error} />
    </div>
  );
}

/**
 * Los datos basicos del contacto, editables sin salir del chat: los mismos
 * campos (y la misma validacion) que "Datos de contacto" en la ficha. El resto
 * (email secundario, otras redes) se edita en la ficha completa.
 */
const BASIC_FIELDS: { key: ContactFieldKey; label: string; prefix?: string; hint?: string; timezonePicker?: boolean }[] = [
  { key: "email", label: "Email" },
  { key: "phone", label: "Teléfono" },
  { key: "whatsapp_phone", label: "WhatsApp", hint: "Solo si es distinto al teléfono" },
  { key: "instagram_username", label: "Instagram", prefix: "@", hint: "Sin la arroba" },
  { key: "country", label: "País" },
  { key: "timezone", label: "Zona", hint: "Con esta le llegan los emails de sus reuniones.", timezonePicker: true },
];

function BasicData({
  contact,
  canEdit,
  onSaved,
  whatsappLid,
}: {
  contact: Contact;
  canEdit: boolean;
  onSaved: () => void;
  /** El id de WhatsApp de una persona que escribio sin compartir su numero. Solo lectura. */
  whatsappLid: string | null;
}) {
  return (
    <PanelSection title="Datos">
      <dl className="space-y-2">
        {BASIC_FIELDS.map((f) => {
          const value = (contact[f.key as keyof Contact] as string | null) ?? "";
          return (
            <div key={f.key} className="grid grid-cols-[76px_1fr] items-start gap-2">
              <dt className="pt-1 text-xs text-muted-foreground">{f.label}</dt>
              <dd className="min-w-0">
                <InlineField
                  key={`${contact.id}:${f.key}`}
                  contactId={contact.id}
                  field={f.key}
                  value={value}
                  label={f.label}
                  prefix={f.prefix}
                  hint={f.hint}
                  timezonePicker={f.timezonePicker}
                  href={contactFieldHref(f.key, value)}
                  canEdit={canEdit}
                  onSaved={onSaved}
                />
              </dd>
            </div>
          );
        })}
        {whatsappLid && (
          <div className="grid grid-cols-[76px_1fr] items-start gap-2">
            <dt className="pt-1 text-xs text-muted-foreground">WhatsApp ID</dt>
            <Tip asChild content="WhatsApp no compartió el número de esta persona: este es su id, y por acá se le responde.">
              <dd className="min-w-0 truncate pt-1 text-sm">
                {whatsappLid.replace("@lid", "")} <span className="text-xs text-muted-foreground">(sin número)</span>
              </dd>
            </Tip>
          </div>
        )}
      </dl>
      {canEdit && <p className="text-[11px] text-muted-foreground">Tocá un dato o el lápiz para editarlo.</p>}
    </PanelSection>
  );
}

function AgentMemory({ contact }: { contact: Contact }) {
  const timeZone = useViewerTimezone();
  const summary = contact.ai_conversation_summary?.trim();
  return (
    <PanelSection title="Memoria del agente" icon={<Brain className="h-3 w-3" />}>
      {summary ? (
        <>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{summary}</p>
          <p className="text-[11px] text-muted-foreground">
            {contact.ai_summary_updated_at
              ? `Actualizada el ${formatDate(contact.ai_summary_updated_at, timeZone)}`
              : "Fecha de actualización no registrada (es anterior al modo borrador)."}{" "}
            La escribe el agente; se revierte desde Agentes → Acciones.
          </p>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          Todavía no hay memoria. El agente la genera cuando se cierra una conversación en la que participó, y la va sumando conversación a conversación.
        </p>
      )}
    </PanelSection>
  );
}

function Channels({
  details,
  accounts,
  canMerge,
  onMerged,
}: {
  details: ContactDetails;
  accounts?: InboxAccountsInfo;
  canMerge: boolean;
  onMerged: () => void;
}) {
  const router = useRouter();
  const [merging, setMerging] = useState(false);
  // Telefono, WhatsApp y email ya estan (editables) en "Datos": aca solo los
  // canales por los que el contacto nos escribio.
  return (
    <PanelSection title="Canales">
      {details.channels.length === 0 ? (
        <p className="text-xs text-muted-foreground">Sin canales vinculados.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {details.channels.map((ch, i) => {
            // El @ con su link, el telefono de WhatsApp con su wa.me, o su @lid si
            // WhatsApp no compartio el numero (lib/contacts/links.ts). El id
            // interno de otras redes no se muestra.
            const { url, label } = channelIdentity(
              ch.platform,
              ch.username,
              ch.platform === "whatsapp" ? ch.senderId : null,
            );
            // Con varias cuentas de la misma red: la nuestra por la que habla.
            const ourAccount = accountToShow(accounts, { channel_id: ch.channelId, platform: ch.platform });
            return (
              <li key={i} className="flex items-center gap-2">
                <PlatformIcon platform={ch.platform} className="h-3.5 w-3.5" size={14} />
                <span className="text-muted-foreground">{platformLabel(ch.platform)}</span>
                {url && label ? (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="truncate text-primary-ink hover:underline">
                    {label}
                  </a>
                ) : (
                  <span className="truncate">{label}</span>
                )}
                {ourAccount && (
                  <Tip asChild content={`Habla con la cuenta ${ourAccount}`}>
                    <span className="truncate text-[11px] text-muted-foreground">· vía {ourAccount}</span>
                  </Tip>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {canMerge && (
        <button
          type="button"
          onClick={() => setMerging(true)}
          className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground hover:underline"
        >
          <Merge className="h-3.5 w-3.5" aria-hidden />
          ¿Te escribe por otro canal? Unir con otro contacto
        </button>
      )}
      {merging && (
        <MergeContactDialog
          contactId={details.contact.id}
          onClose={() => setMerging(false)}
          onMerged={() => {
            setMerging(false);
            // La conversación ya apunta al contacto que quedó: la bandeja y el panel se vuelven a pedir.
            router.refresh();
            onMerged();
          }}
        />
      )}
    </PanelSection>
  );
}

function Activity({ contact }: { contact: Contact }) {
  const timeZone = useViewerTimezone();
  // Sin la lista de toques: el panel es chico y no hace una consulta mas. El
  // camino completo esta en la ficha del contacto (F88).
  const attribution = buildAttributionView({ attribution: contact.attribution });
  return (
    <PanelSection title="Actividad">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Última interacción</dt>
        <dd>{formatDate(contact.last_interaction_at, timeZone)}</dd>
        <dt className="text-muted-foreground">Creado</dt>
        <dd>{formatDate(contact.created_at, timeZone)}</dd>
        {attribution.first && (
          <>
            <dt className="text-muted-foreground">{attribution.last ? "Origen" : "Origen (único toque)"}</dt>
            <Tip asChild content={attribution.first.text}>
              <dd className="min-w-0 break-words">{attribution.first.text}</dd>
            </Tip>
          </>
        )}
        {attribution.last && (
          <>
            <dt className="text-muted-foreground">Último toque</dt>
            <Tip asChild content={attribution.last.text}>
              <dd className="min-w-0 break-words">{attribution.last.text}</dd>
            </Tip>
          </>
        )}
      </dl>
    </PanelSection>
  );
}

function DoNotContact({ contact, isAdmin, onSaved }: { contact: Contact; isAdmin: boolean; onSaved: () => void }) {
  const timeZone = useViewerTimezone();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const marked = contact.do_not_contact;

  function apply(next: boolean) {
    setConfirming(false);
    start(async () => {
      const result = await setDoNotContact(contact.id, next);
      if (!result.ok) return setError(result.error);
      setError(null);
      onSaved();
    });
  }

  return (
    <section className="mt-6 space-y-2 border-t-4 border-double border-border p-4">
      <h4 className="flex items-center gap-1.5 text-xs font-medium uppercase text-red-700 dark:text-red-400">
        <ShieldOff className="h-3 w-3" />
        No contactar
      </h4>
      {marked ? (
        <>
          <p className="text-xs text-muted-foreground">
            Marcado{contact.do_not_contact_reason ? ` (${contact.do_not_contact_reason})` : ""}
            {contact.do_not_contact_at ? ` el ${formatDate(contact.do_not_contact_at, timeZone)}` : ""}. Sus secuencias están pausadas.
          </p>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={pending}
              className="rounded-lg border border-input px-3 py-1.5 text-xs font-medium hover:bg-accent disabled:opacity-50"
            >
              Quitar la marca
            </button>
          ) : (
            <p className="text-[11px] text-muted-foreground">Solo Owner y Admin pueden quitar la marca.</p>
          )}
        </>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">Pausa las secuencias activas del contacto y avisa antes de cada envío manual.</p>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
          >
            {pending && <Loader2 className="h-3 w-3 animate-spin" />}
            Marcar como no contactar
          </button>
        </>
      )}
      <ActionError message={error} />
      <ConfirmDialog
        open={confirming}
        title={marked ? "¿Quitar la marca de no contactar?" : "¿Marcar como no contactar?"}
        message={
          marked
            ? "Las secuencias pausadas por la marca no se reanudan solas."
            : "Se pausan las secuencias activas de este contacto, y cada envío manual va a pedir confirmación."
        }
        confirmLabel={marked ? "Quitar la marca" : "Marcar"}
        destructive={!marked}
        onConfirm={() => apply(!marked)}
        onCancel={() => setConfirming(false)}
      />
    </section>
  );
}
