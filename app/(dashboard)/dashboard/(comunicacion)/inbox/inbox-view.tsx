"use client";

import { useState, useEffect, useCallback, useTransition } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { MessageSquare, RefreshCw } from "lucide-react";
import { ConversationList } from "@/components/inbox/conversation-list";
import { MessageThread, type InboxAsset } from "@/components/inbox/message-thread";
import { ContactPanel } from "@/components/inbox/contact-panel";
import { KnownGate } from "@/components/inbox/known-gate";
import { GroupThreadPanel } from "@/components/inbox/groups/group-thread-panel";
import { useGroupListRealtime } from "@/components/inbox/groups/use-group-list-realtime";
import { knownLabel } from "@/lib/inbox/known";
import { customerLabel, markGate } from "@/lib/inbox/marks";
import { assigneeName } from "@/lib/inbox/assignee";
import { inboxLayoutClasses, type ContactPanelPref } from "@/lib/inbox/layout";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { Database } from "@/lib/types/database";
import type { ConversationRow } from "@/lib/inbox/types";
import type { InboxAccountsInfo } from "@/lib/inbox/accounts";
import type { FilterSummaryCatalog } from "@/lib/inbox/filter-summary";
import type { GroupListRow, SelectedGroup, ThreadMessage } from "@/lib/whatsapp-groups/thread";
import { countActiveFilters, type InboxFilters } from "@/lib/inbox/filters";
import type { DateRange } from "@/lib/dates";
import type { ListCursor } from "@/lib/inbox/list-cursor";
import type { ChannelAgentInfo } from "@/lib/agent/public";
import type { PendingDraftCounts } from "@/lib/agent/drafts/pending-count";

type Conversation = ConversationRow;

/** Estable entre renders: la lista re-siembra sus chats cuando cambia lo que recibe. */
const NO_DRAFT_IDS: string[] = [];
type Message = Database["public"]["Tables"]["messages"]["Row"];

export function InboxView({
  conversations,
  workspaceId,
  assets,
  canManageAssets = false,
  canCreateTask = false, // @plantilla-quitar(tareas)
  canViewAgentRuns = false,
  canAssignConversations = false,
  canEditContacts = false,
  canDeleteContacts = false,
  canMergeContacts = false,
  canDeleteConversations = false,
  replyChannelIds,
  workspaceName,
  selected: selectedFromServer,
  total,
  listQuery,
  initialCursor = null,
  initialHasMore = false,
  filters,
  dateRange,
  tags,
  members,
  agentByChannel,
  providerByChannel,
  accounts,
  currentUserId,
  isAdmin,
  draftCounts,
  draftConversationIds = NO_DRAFT_IDS,
  hasGroups = false,
  unidentifiedCount = 0,
  groups = [],
  groupsTotal = 0,
  selectedGroup: selectedGroupFromServer = null,
  groupThread = [],
  canCreateGroupAutomation = false,
  canManageGroups = false,
  filterCatalog,
}: {
  conversations: Conversation[];
  workspaceId: string;
  /** La banca de recursos del workspace (los seis tipos), para el widget del composer. */
  assets: InboxAsset[];
  /** Puede crear recursos (`templates.manage`): el widget vacio le ofrece crear el primero. */
  canManageAssets?: boolean;
  /** Puede crear tareas (`tasks.edit`): la bandeja ofrece «Crear tarea» sobre la conversacion.  @plantilla-quitar(tareas) */
  canCreateTask?: boolean; // @plantilla-quitar(tareas)
  /** Puede ver las corridas del agente (`agents.view`): el panel "Qué hizo el agente" ofrece abrir la corrida. */
  canViewAgentRuns?: boolean;
  /** `contacts.assign`: cambia el responsable de cualquier conversación (sin la clave, solo "Tomar"). */
  canAssignConversations?: boolean;
  /** `contacts.edit` / `contacts.delete`: marcar y quitar "Conocido". */
  canEditContacts?: boolean;
  canDeleteContacts?: boolean;
  /** `contacts.merge`: «Unir con otro contacto» en el panel. */
  canMergeContacts?: boolean;
  /** `conversations.delete`: «Eliminar conversación» en el "⋯" de cada fila (la Papelera). */
  canDeleteConversations?: boolean;
  /** Las cuentas donde puede responder (00249): `null` = en todas las que ve. */
  replyChannelIds?: string[] | null;
  workspaceName: string;
  /**
   * La conversacion de ?c= resuelta en el servidor al cargar la pagina (F16).
   * Hace falta solo para un link a una conversacion que no esta en la pagina
   * de la lista; la que se muestra se decide abajo, en el navegador.
   */
  selected: Conversation | null;
  total: number;
  /** La parte de la URL con los filtros: la lista la manda al pedir mas chats o los que cambiaron en vivo. */
  listQuery: string;
  /** Donde arranca la segunda tanda (scroll infinito). */
  initialCursor?: ListCursor | null;
  initialHasMore?: boolean;
  filters: InboxFilters;
  dateRange: DateRange;
  tags: { id: string; name: string; color: string | null; disablesAgent?: boolean; assignsTo?: string | null }[];
  members: { userId: string; label: string }[];
  /** Por canal: si el agente de IA lo atiende y por que no (Fase 3). */
  agentByChannel: Record<string, ChannelAgentInfo>;
  /** Por canal: su `provider` (evolution/zernio/resend), para saber que tipos de recurso se pueden mandar. */
  providerByChannel: Record<string, string>;
  /** Las cuentas por canal: cuales redes tienen varias y como se llama cada una. */
  accounts: InboxAccountsInfo;
  /** Para el panel del contacto (Bloque 2c): editar setter y vendedor. */
  currentUserId: string;
  isAdmin: boolean;
  /** Borradores esperando, para la pestana "Borradores (N)" (Bloque 2d). */
  draftCounts?: PendingDraftCounts;
  /** Las conversaciones de la pagina con un borrador vivo: llevan un chip. */
  draftConversationIds?: string[];
  /** Hay grupos de WhatsApp activados para ver (00280). */
  hasGroups?: boolean;
  /** Chats que la lista oculta por defecto (00296). */
  unidentifiedCount?: number;
  /** Los grupos de esta pagina, ya filtrados; van intercalados con los chats. */
  groups?: GroupListRow[];
  /** Cuantos grupos cumplen los filtros, en todas las paginas. */
  groupsTotal?: number;
  /** El grupo de ?g= y su hilo, resueltos en el servidor. */
  selectedGroup?: SelectedGroup | null;
  groupThread?: ThreadMessage[];
  /** `flows.edit`: crear una automatización desde un mensaje del grupo. */
  canCreateGroupAutomation?: boolean;
  /** `channels.manage`: el vacío de los grupos lleva a donde se activan. */
  canManageGroups?: boolean;
  filterCatalog?: FilterSummaryCatalog;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  // «Datos del contacto» en la computadora: en `auto` se ve solo si entran las
  // tres columnas (lo decide el ancho de la bandeja, ver lib/inbox/layout.ts).
  const [panelPref, setPanelPref] = useState<ContactPanelPref>("auto");
  // En el telefono el panel del contacto es una hoja que se abre a pedido:
  // abierto por defecto taparia el hilo entero.
  const [contactSheetOpen, setContactSheetOpen] = useState(false);
  // Sube cuando se guarda en el contacto un dato desde un mensaje: el panel «Datos» vuelve a leer (no tiene realtime).
  const [contactVersion, setContactVersion] = useState(0);
  const bumpContactVersion = useCallback(() => setContactVersion((v) => v + 1), []);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Imports conversations that already exist in Zernio (e.g. from before the
  // webhook was registered), then refreshes the server-rendered list.
  async function handleSyncConversations() {
    setSyncing(true);
    setSyncError(null);
    try {
      const res = await fetch("/api/v1/channels/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok || data.error) {
        setSyncError(data.error || "Sync failed");
        return;
      }
      router.refresh();
    } catch {
      setSyncError("Failed to sync. Check your connection.");
    } finally {
      setSyncing(false);
    }
  }

  const hasFilters = countActiveFilters(filters) > 0;

  /**
   * Abrir una conversacion cambia la URL en vez de guardar la fila en un
   * estado local. Asi el hilo sobrevive a un refresh y el link se puede
   * compartir.
   *
   * Pero NO va al servidor: la fila ya esta en `conversations`, que es lo que
   * el servidor acaba de traer (y que el realtime refresca), asi que la que se
   * muestra nunca es una copia congelada. Antes cada clic volvia a correr la
   * pagina entera de la bandeja (filtros, miembros, agentes, la banca de
   * recursos, borradores...) para pintar el mismo listado con otra fila
   * marcada. `replaceState` actualiza la URL y Next mantiene
   * `useSearchParams` al dia.
   */
  const selectedId = searchParams.get("c");
  const groupId = searchParams.get("g");
  // Un grupo abierto le gana a la conversacion: abrir uno saca ?c= y al reves.
  // Una fila cargada al bajar (scroll infinito) no esta en `conversations`, que es solo la primera tanda:
  // se recuerda la que se eligio.
  const [pickedRow, setPickedRow] = useState<Conversation | null>(null);
  const selected = selectedId && !groupId
    ? (conversations.find((c) => c.id === selectedId) ??
      (pickedRow?.id === selectedId ? pickedRow : null) ??
      (selectedFromServer?.id === selectedId ? selectedFromServer : null))
    : null;

  // Conocido (00256) y Cliente (00268): quien no lo marco ni lo tiene a cargo
  // ve primero un aviso, y el chat no se carga ni se marca como leido hasta que
  // elige abrirlo.
  const [revealedKnown, setRevealedKnown] = useState<Set<string>>(() => new Set());
  const gateMark =
    selected && !revealedKnown.has(selected.id)
      ? markGate(selected.contacts, { assignedTo: selected.assigned_to ?? null, viewerId: currentUserId })
      : null;
  const gated = gateMark !== null;

  const replaceQuery = useCallback(
    (next: URLSearchParams) => {
      const query = next.toString();
      window.history.replaceState(null, "", `${pathname}${query ? `?${query}` : ""}`);
    },
    [pathname],
  );

  const handleSelect = useCallback(
    (c: Conversation) => {
      setPickedRow(c);
      const next = new URLSearchParams(searchParams.toString());
      next.delete("g");
      next.set("c", c.id);
      replaceQuery(next);
    },
    [replaceQuery, searchParams],
  );

  // Un grupo, a diferencia de una conversacion, no tiene sus mensajes en el navegador: su hilo lo arma el servidor.
  // Mientras llega, la fila queda marcada y el panel muestra que esta cargando.
  const [openingGroup, startOpeningGroup] = useTransition();
  const [openingGroupId, setOpeningGroupId] = useState<string | null>(null);
  const selectedGroup = selectedGroupFromServer?.id === groupId ? selectedGroupFromServer : null;
  const opening = openingGroup ? openingGroupId : null;

  const handleSelectGroup = useCallback(
    (id: string) => {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("c");
      next.set("g", id);
      setOpeningGroupId(id);
      startOpeningGroup(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
    },
    [pathname, router, searchParams],
  );

  /** Una conversación se mandó a la Papelera: si era la abierta, se cierra (saca ?c=). El diálogo refresca la lista. */
  const handleConversationDeleted = useCallback(
    (conversationId: string) => {
      if (searchParams.get("c") !== conversationId) return;
      const next = new URLSearchParams(searchParams.toString());
      next.delete("c");
      setContactSheetOpen(false);
      replaceQuery(next);
    },
    [replaceQuery, searchParams],
  );

  useGroupListRealtime(workspaceId, hasGroups && filters.listType !== "chats");

  /** Telefono: volver del hilo a la lista (saca ?c= y ?g= de la URL). */
  const handleBack = useCallback(() => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete("c");
    next.delete("g");
    setContactSheetOpen(false);
    replaceQuery(next);
  }, [replaceQuery, searchParams]);

  // Load messages when a conversation is selected
  useEffect(() => {
    if (!selected || gated) {
      setMessages([]);
      return;
    }

    async function loadMessages() {
      setLoadingMessages(true);
      try {
        const res = await fetch(
          `/api/v1/messages?conversationId=${selected!.id}`
        );
        if (res.ok) {
          const data = await res.json();
          setMessages(data ?? []);
        } else {
          console.error("Failed to load messages:", res.status);
          setMessages([]);
        }
      } catch (err) {
        console.error("Failed to load messages:", err);
        setMessages([]);
      } finally {
        setLoadingMessages(false);
      }

      // Mark as read
      if (selected!.unread_count > 0) {
        const supabase = createClient();
        await supabase
          .from("conversations")
          .update({ unread_count: 0 })
          .eq("id", selected!.id);
      }
    }

    loadMessages();
  }, [selected?.id, gated]);

  const anyOpen = !!selected || !!selectedGroup || !!opening;
  const hasPanel = !!selected?.contact_id && !gated;
  const layout = inboxLayoutClasses(panelPref, hasPanel);

  /** El botón del encabezado: en el teléfono abre la hoja; en la computadora, la columna. */
  const openContact = useCallback(() => {
    if (window.matchMedia("(min-width: 768px)").matches) setPanelPref("open");
    else setContactSheetOpen(true);
  }, []);

  return (
    // En el telefono (Bloque 2d) es lista -> hilo a pantalla completa: con una
    // conversacion abierta se ve el hilo, sin ninguna se ve la lista.
    // `@container/inbox`: las columnas se acomodan por el ancho de la bandeja, no
    // de la pantalla (el menu lateral y el asistente le sacan lugar).
    <div className="@container/inbox relative flex h-full">
      {/* Left panel: Conversation list */}
      <div className={cn("w-full flex-shrink-0 md:block md:w-80 3xl:w-96", anyOpen ? "hidden" : "block", layout.list)}>
        <ConversationList
          conversations={conversations}
          workspaceId={workspaceId}
          selectedId={selected?.id ?? null}
          onSelect={handleSelect}
          filters={filters}
          dateRange={dateRange}
          total={total}
          listQuery={listQuery}
          initialCursor={initialCursor}
          initialHasMore={initialHasMore}
          draftCounts={draftCounts}
          draftConversationIds={draftConversationIds}
          accounts={accounts}
          members={members}
          currentUserId={currentUserId}
          canEditContacts={canEditContacts}
          canDeleteContacts={canDeleteContacts}
          canDeleteConversations={canDeleteConversations}
          onConversationDeleted={handleConversationDeleted}
          hasGroups={hasGroups}
          unidentifiedCount={unidentifiedCount}
          groups={groups}
          groupsTotal={groupsTotal}
          selectedGroupId={opening ?? selectedGroup?.id ?? null}
          onSelectGroup={handleSelectGroup}
          canManageGroups={canManageGroups}
          filterCatalog={filterCatalog}
          tags={tags}
        />
      </div>

      {/* Center panel: Message thread */}
      <div className={cn("min-h-0 min-w-0 flex-1 flex-col md:flex", anyOpen ? "flex" : "hidden")}>
        <div className="min-h-0 flex-1">
          {/* El CTA de sincronizar es para una bandeja que nunca recibio nada.
              Una bandeja vacia porque el filtro no encontro nada es otra cosa:
              ahi el aviso lo da la lista de la izquierda y ofrecer "traer
              conversaciones de Zernio" solo confunde. */}
          {opening ? (
            <div className="flex h-full items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-disabled-foreground border-t-transparent" />
            </div>
          ) : selectedGroup ? (
            <GroupThreadPanel
              key={selectedGroup.id}
              group={selectedGroup}
              thread={groupThread}
              canCreateAutomation={canCreateGroupAutomation}
              onBack={handleBack}
            />
          ) : conversations.length === 0 && groups.length === 0 && !hasFilters ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <MessageSquare className="h-10 w-10 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium text-muted-foreground">
                Todavía no hay conversaciones
              </p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Si ya tenés conversaciones en Zernio, traelas para verlas acá.
              </p>
              <button
                onClick={handleSyncConversations}
                disabled={syncing}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
              >
                <RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} />
                {syncing ? "Trayendo..." : "Traer conversaciones"}
              </button>
              {syncError && (
                <p className="mt-2 text-xs text-destructive">{syncError}</p>
              )}
            </div>
          ) : gated && selected ? (
            <KnownGate
              mark={gateMark ?? "known"}
              title={
                gateMark === "customer"
                  ? customerLabel(
                      assigneeName(members, selected.contacts?.customer_marked_by ?? null) ?? assigneeName(members, selected.assigned_to),
                      selected.contacts?.customer_source,
                    )
                  : knownLabel(assigneeName(members, selected.contacts?.known_marked_by ?? null) ?? assigneeName(members, selected.assigned_to))
              }
              contactName={selected.contacts?.display_name ?? null}
              onOpen={() => setRevealedKnown((prev) => new Set(prev).add(selected.id))}
              onBack={handleBack}
            />
          ) : loadingMessages && selected ? (
            <div className="flex h-full items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-disabled-foreground border-t-transparent" />
            </div>
          ) : (
            <MessageThread
              conversation={selected}
              messages={messages}
              assets={assets}
              canManageAssets={canManageAssets}
              canCreateTask={canCreateTask} // @plantilla-quitar(tareas)
              canViewAgentRuns={canViewAgentRuns}
              canReply={!selected || !replyChannelIds || replyChannelIds.includes(selected.channel_id)}
              workspaceName={workspaceName}
              agentInfo={selected ? agentByChannel[selected.channel_id] ?? null : null}
              channelProvider={selected ? providerByChannel[selected.channel_id] ?? null : null}
              accounts={accounts}
              members={members}
              currentUserId={currentUserId}
              canAssignConversations={canAssignConversations}
              canEditContacts={canEditContacts}
              canDeleteContacts={canDeleteContacts}
              onContactUpdated={bumpContactVersion}
              onBack={selected ? handleBack : undefined}
              onOpenContact={selected?.contact_id ? openContact : undefined}
              contactButtonClassName={layout.contactButton}
            />
          )}
        </div>
      </div>

      {/* Right panel: Contact info. En la computadora es la tercera columna; en
          el telefono, una hoja a pantalla completa que se abre a pedido. Una
          sola instancia, para no cargar el contacto dos veces. */}
      {hasPanel && selected?.contact_id && (panelPref !== "closed" || contactSheetOpen) && (
        <div
          className={cn(
            // z-50: por encima de la pestañita del asistente (z-40).
            contactSheetOpen ? "fixed inset-0 z-50 flex bg-background md:static md:z-auto" : "hidden",
            layout.panel,
          )}
        >
          <ContactPanel
            contactId={selected.contact_id}
            workspaceId={workspaceId}
            onClose={() => (contactSheetOpen ? setContactSheetOpen(false) : setPanelPref("closed"))}
            members={members}
            allTags={tags}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            canEdit={canEditContacts}
            canAssign={canAssignConversations}
            canMerge={canMergeContacts}
            accounts={accounts}
            refreshKey={contactVersion}
          />
        </div>
      )}
    </div>
  );
}
