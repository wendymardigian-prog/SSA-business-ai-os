"use client";

import { useViewerTimezone } from "@/components/dashboard-chrome";
import { useState, useRef, useEffect } from "react";
import {
  Check,
  Copy,
  Plug,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Loader2,
  Trash2,
  QrCode,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { WhatsAppConnectModal } from "@/components/channels/whatsapp-connect-modal";
import { WhatsappCallSettings } from "@/components/channels/whatsapp-call-settings";
import { WhatsappHistoryReview } from "@/components/channels/whatsapp-history-review";
import { WhatsappGroupSettings } from "@/components/channels/whatsapp-group-settings";
import { WhatsappBanRiskNotice } from "@/components/channels/whatsapp-ban-risk-notice";
import { WhatsappSendPace } from "@/components/channels/whatsapp-send-pace";
import { PlatformIcon } from "@/components/platform-icon";
import type { Database } from "@/lib/types/database";
import { CHANNELS_RETURN_KEY, returnTargetOrDefault } from "@/lib/channels/return-to";
import {
  PLATFORMS,
  PLATFORM_LABELS,
  platformLabel,
  type Platform,
} from "@/lib/platforms";
import { getDmLink } from "@/lib/contacts/links";
import { importStatusView } from "@/lib/channels/import-status";
import { Tip } from "@/components/ui/tooltip";

/** Cada cuanto se vuelve a mirar una importacion en curso. */
const IMPORT_POLL_MS = 10_000;

export type Channel = Database["public"]["Tables"]["channels"]["Row"];

/**
 * Los canales conectados, con Sincronizar y Conectar canal.
 *
 * Es el cuerpo de la pagina /dashboard/channels Y de la pestaña Cuentas de
 * Zernio y de Evolution en Integraciones: "cuentas" y "canales" son lo mismo,
 * asi que se ven en un solo lugar y con los mismos botones.
 *
 *  - `provider` = "zernio": solo los canales de Zernio, con Sincronizar y el
 *    selector de redes (sin WhatsApp ni email, que no pasan por Zernio).
 *  - `provider` = "evolution": solo WhatsApp, con su boton de QR (no hay
 *    sincronizar: Evolution reporta su estado en vivo).
 *  - sin `provider`: todos, como siempre (la pagina de canales).
 *
 * `returnTo` es a donde vuelve la persona despues de conectar una cuenta por
 * OAuth (ver lib/channels/return-to.ts).
 */
export function ChannelsPanel({
  channels: initialChannels,
  provider,
  returnTo,
}: {
  channels: Channel[];
  provider?: "zernio" | "evolution";
  returnTo?: string;
}) {
  const timeZone = useViewerTimezone();
  const [channels, setChannels] = useState(initialChannels);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [webhookError, setWebhookError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [channelToDelete, setChannelToDelete] = useState<Channel | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [channelToDisconnect, setChannelToDisconnect] = useState<Channel | null>(null);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [showPlatformPicker, setShowPlatformPicker] = useState(false);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [whatsappChannel, setWhatsappChannel] = useState<Channel | null>(null);
  const [connectingWhatsapp, setConnectingWhatsapp] = useState(false);
  const [retryingImportId, setRetryingImportId] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  // La importacion de conversaciones corre en la cola (00267): mientras alguna
  // este en marcha, se vuelve a leer su avance cada tanto. Solo esa columna.
  const runningImportIds = channels
    .filter((c) => importStatusView(c.inbox_import, () => "")?.running)
    .map((c) => c.id)
    .join(",");
  useEffect(() => {
    if (!runningImportIds) return;
    const ids = runningImportIds.split(",");
    const timer = window.setInterval(async () => {
      const { data, error } = await createClient()
        .from("channels")
        .select("id, inbox_import")
        .in("id", ids);
      if (error || !data) return;
      const byId = new Map(data.map((row) => [row.id, row.inbox_import]));
      setChannels((prev) =>
        prev.map((c) => (byId.has(c.id) ? { ...c, inbox_import: byId.get(c.id) ?? null } : c)),
      );
    }, IMPORT_POLL_MS);
    return () => window.clearInterval(timer);
  }, [runningImportIds]);

  async function handleRetryImport(channel: Channel) {
    setRetryingImportId(channel.id);
    try {
      const res = await fetch(`/api/v1/channels/${channel.id}/import`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) {
        setSyncMessage(data.error || "No pude volver a importar. Probá de nuevo en un rato.");
        setTimeout(() => setSyncMessage(null), 6000);
        return;
      }
      // Se marca como en curso ya: el siguiente vistazo trae el avance real.
      const { data: fresh } = await createClient()
        .from("channels")
        .select("id, inbox_import")
        .eq("id", channel.id)
        .maybeSingle();
      if (fresh) {
        setChannels((prev) => prev.map((c) => (c.id === channel.id ? { ...c, inbox_import: fresh.inbox_import } : c)));
      }
    } catch {
      setSyncMessage("No pude contactar al servidor. Revisá tu conexión.");
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setRetryingImportId(null);
    }
  }

  // Close picker on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowPlatformPicker(false);
      }
    }
    if (showPlatformPicker) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showPlatformPicker]);

  async function handleConnect(platform: Platform) {
    setConnecting(platform);
    try {
      const res = await fetch("/api/v1/channels/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform }),
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setSyncMessage(data.error || "No pude conectar");
        setTimeout(() => setSyncMessage(null), 4000);
        return;
      }

      if (data.authUrl) {
        // Recordar a donde volver: el callback sincroniza y redirige ahi.
        try {
          window.sessionStorage.setItem(CHANNELS_RETURN_KEY, returnTargetOrDefault(returnTo));
        } catch {
          // Sin sessionStorage (modo privado): vuelve a la pagina de canales.
        }
        window.location.href = data.authUrl;
      }
    } catch {
      setSyncMessage("No pude iniciar la conexión");
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setConnecting(null);
      setShowPlatformPicker(false);
    }
  }

  /**
   * WhatsApp no pasa por Zernio sino por Evolution API, asi que tiene su
   * propio flujo: se prepara la instancia en el servidor y despues se vincula
   * escaneando el QR. Un workspace puede tener VARIOS numeros: sin `channelId`
   * se agrega uno nuevo; con el, se reconecta ese numero (idempotente).
   */
  async function handleConnectWhatsapp(channelId?: string) {
    setConnectingWhatsapp(true);
    setShowPlatformPicker(false);
    try {
      const res = await fetch("/api/v1/channels/whatsapp", {
        method: "POST",
        ...(channelId
          ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channelId }) }
          : {}),
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setSyncMessage(data.error || "No pude preparar WhatsApp");
        setTimeout(() => setSyncMessage(null), 8000);
        return;
      }

      const channel: Channel = data.channel;
      setChannels((prev) => {
        const rest = prev.filter((c) => c.id !== channel.id);
        return [channel, ...rest];
      });
      setWhatsappChannel(channel);
    } catch {
      setSyncMessage("No pude contactar al servidor");
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setConnectingWhatsapp(false);
    }
  }

  function handleWhatsappConnected(channel: Channel) {
    setChannels((prev) => prev.map((c) => (c.id === channel.id ? channel : c)));
    setWhatsappChannel(channel);
  }

  async function handleSync() {
    setSyncing(true);
    setSyncMessage(null);

    try {
      const res = await fetch("/api/v1/channels/sync", { method: "POST" });
      const data = await res.json();

      if (!res.ok || data.error) {
        setSyncMessage(data.error || "Falló la sincronización");
        return;
      }

      const syncedChannels: Channel[] = data.channels ?? [];
      setChannels(syncedChannels);
      const {
        created,
        updated,
        deactivated,
        importsStarted = 0,
        failed = [],
        skipped = [],
      } = data.synced;
      const nothingChanged =
        created === 0 && updated === 0 && deactivated === 0 && importsStarted === 0;

      // Si el webhook no se pudo registrar, no entra ni un mensaje: eso gana
      // sobre cualquier otro resultado del sync.
      const webhook = data.webhook as
        | { url?: string; action?: string; error?: string }
        | undefined;
      if (webhook?.error) {
        setWebhookError(webhook.error);
      } else {
        setWebhookError(null);
      }

      if (webhook?.error) {
        setSyncMessage(null);
      } else if (failed.length > 0) {
        setSyncMessage(`No pude guardar algunos canales: ${failed.join("; ")}`);
      } else if (nothingChanged && syncedChannels.length === 0 && skipped.length > 0) {
        setSyncMessage(
          `Nada para conectar: el sistema no soporta ${skipped.join(", ")}`
        );
      } else if (nothingChanged) {
        setSyncMessage("Todos los canales están al día");
      } else {
        const parts = [];
        if (created > 0) parts.push(`${created} agregados`);
        if (updated > 0) parts.push(`${updated} actualizados`);
        if (deactivated > 0) parts.push(`${deactivated} desactivados`);
        // La importacion sigue en la cola: su avance se ve en la tarjeta de cada canal.
        if (importsStarted > 0) parts.push("importando conversaciones en segundo plano");
        setSyncMessage(parts.join(", "));
      }
      setTimeout(() => setSyncMessage(null), failed.length > 0 ? 10000 : 4000);
    } catch {
      setSyncMessage("No pude sincronizar. Revisá tu conexión.");
    } finally {
      setSyncing(false);
    }
  }

  async function handleToggleActive(channel: Channel) {
    setTogglingId(channel.id);
    const supabase = createClient();

    const { error } = await supabase
      .from("channels")
      .update({ is_active: !channel.is_active })
      .eq("id", channel.id);

    if (!error) {
      setChannels((prev) =>
        prev.map((c) =>
          c.id === channel.id ? { ...c, is_active: !c.is_active } : c
        )
      );
    }
    setTogglingId(null);
  }

  async function handleDelete() {
    if (!channelToDelete) return;
    const id = channelToDelete.id;
    setChannelToDelete(null);
    setDeletingId(id);

    try {
      const res = await fetch(`/api/v1/channels/${id}`, { method: "DELETE" });
      const data = await res.json();

      if (!res.ok || data.error) {
        setSyncMessage(data.error || "No pude eliminar el canal");
        setTimeout(() => setSyncMessage(null), 4000);
        return;
      }

      setChannels((prev) => prev.filter((c) => c.id !== id));
    } catch {
      setSyncMessage("No pude eliminar el canal. Revisá tu conexión.");
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setDeletingId(null);
      setChannelToDelete(null);
    }
  }

  /**
   * Cierra la sesion de WhatsApp pero conserva el canal y todo su historial. Es lo que
   * se usa para volver a escanear el QR: «Eliminar» borra el historial para siempre.
   */
  async function handleDisconnect() {
    if (!channelToDisconnect) return;
    const id = channelToDisconnect.id;
    setChannelToDisconnect(null);
    setDisconnectingId(id);
    try {
      const res = await fetch(`/api/v1/channels/whatsapp/${id}/disconnect`, { method: "POST" });
      const data = await res.json();
      if (!res.ok || data.error) {
        setSyncMessage(data.error || "No pude desconectar el número");
        setTimeout(() => setSyncMessage(null), 6000);
        return;
      }
      const channel: Channel = data.channel;
      setChannels((prev) => prev.map((c) => (c.id === channel.id ? channel : c)));
      setSyncMessage("Número desconectado. El historial quedó intacto: tocá Reconectar cuando quieras.");
      setTimeout(() => setSyncMessage(null), 6000);
    } catch {
      setSyncMessage("No pude desconectar el número. Revisá tu conexión.");
      setTimeout(() => setSyncMessage(null), 4000);
    } finally {
      setDisconnectingId(null);
    }
  }

  // Que canales se ven y que se puede conectar, segun el proveedor.
  const visibleChannels = provider ? channels.filter((c) => c.provider === provider) : channels;
  const connectablePlatforms =
    provider === "zernio" ? PLATFORMS.filter((p) => p !== "whatsapp" && p !== "email") : PLATFORMS;

  const toolbar = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {syncMessage && <span className="text-xs text-muted-foreground">{syncMessage}</span>}
      {provider !== "evolution" && (
        <button
          onClick={handleSync}
          disabled={syncing}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} />
          {syncing ? "Sincronizando..." : "Sincronizar"}
        </button>
      )}
      {provider === "evolution" ? (
        <button
          onClick={() => handleConnectWhatsapp()}
          disabled={connectingWhatsapp}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {connectingWhatsapp ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
          {visibleChannels.length > 0 ? "Conectar otro número" : "Conectar WhatsApp"}
        </button>
      ) : (
        <div className="relative" ref={pickerRef}>
          <button
            onClick={() => setShowPlatformPicker(!showPlatformPicker)}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            Conectar canal
          </button>
          {showPlatformPicker && (
            <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-border bg-card p-2 shadow-lg">
              {connectablePlatforms.map((p) => (
                <button
                  key={p}
                  onClick={() => (p === "whatsapp" ? handleConnectWhatsapp() : handleConnect(p))}
                  disabled={connecting === p || (p === "whatsapp" && connectingWhatsapp)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {connecting === p || (p === "whatsapp" && connectingWhatsapp) ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <PlatformIcon platform={p} className="h-4 w-4" size={16} />
                  )}
                  {PLATFORM_LABELS[p]}
                  {p === "whatsapp" && <span className="ml-auto text-[10px] text-muted-foreground">por QR</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col">
      <div className="mb-4">{toolbar}</div>

      {/* Channel cards */}
      <div>
        {provider === "evolution" && <WhatsappBanRiskNotice className="mb-4" />}
        {webhookError && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">
                No se pudo registrar el webhook: no van a entrar mensajes nuevos
              </p>
              <p className="mt-1 text-xs">{webhookError}</p>
            </div>
          </div>
        )}
        {visibleChannels.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Plug className="h-10 w-10 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium text-muted-foreground">
              {provider === "evolution" ? "Todavía no hay un número de WhatsApp conectado" : "Todavía no hay canales"}
            </p>
            <p className="mt-1 max-w-xs text-center text-xs text-muted-foreground">
              {provider === "evolution"
                ? "Vinculá tu WhatsApp escaneando un código QR desde el teléfono."
                : "Conectá una cuenta de redes sociales para empezar a armar flows y automatizar conversaciones."}
            </p>
            <button
              onClick={() => (provider === "evolution" ? handleConnectWhatsapp() : setShowPlatformPicker(true))}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <Plus className="h-4 w-4" />
              {provider === "evolution" ? "Conectar WhatsApp" : "Conectar canal"}
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {visibleChannels.map((channel) => {
              const label = platformLabel(channel.platform);
              return (
                <div
                  key={channel.id}
                  className="rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-sm"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      {/* Avatar with platform badge */}
                      <div className="relative">
                        {channel.profile_picture ? (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={channel.profile_picture}
                              alt={channel.display_name ?? channel.username ?? label}
                              className="h-10 w-10 rounded-lg object-cover"
                            />
                            <div className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-background">
                              <PlatformIcon
                                platform={channel.platform}
                                className="h-3 w-3"
                                size={12}
                              />
                            </div>
                          </>
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                            <PlatformIcon
                              platform={channel.platform}
                              className="h-5 w-5"
                            />
                          </div>
                        )}
                      </div>

                      <div>
                        <p className="text-sm font-medium">
                          {channel.display_name ??
                            channel.username ??
                            label}
                        </p>
                        {channel.username && (
                          <p className="text-xs text-muted-foreground">
                            @{channel.username}
                          </p>
                        )}
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {label}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <Tip
                        content={
                          channel.is_active
                            ? "El canal está activo. Click para desactivarlo."
                            : "El canal está inactivo. Click para activarlo."
                        }
                      >
                        <button
                          onClick={() => handleToggleActive(channel)}
                          disabled={togglingId === channel.id}
                          aria-label={
                            channel.is_active
                              ? "El canal está activo. Click para desactivarlo."
                              : "El canal está inactivo. Click para activarlo."
                          }
                          className={cn(
                            "rounded-lg p-2 transition-colors",
                            channel.is_active
                              ? "text-green-600 hover:bg-green-100"
                              : "text-muted-foreground hover:bg-muted"
                          )}
                        >
                          {channel.is_active ? (
                            <Power className="h-4 w-4" />
                          ) : (
                            <PowerOff className="h-4 w-4" />
                          )}
                        </button>
                      </Tip>
                      <Tip content="Eliminar canal">
                        <button
                          onClick={() => setChannelToDelete(channel)}
                          disabled={deletingId === channel.id}
                          aria-label="Eliminar canal"
                          className="rounded-lg p-2 text-muted-foreground hover:bg-red-100 hover:text-red-600 transition-colors"
                        >
                          {deletingId === channel.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </Tip>
                    </div>
                  </div>

                  {/* WhatsApp por Evolution reporta su estado real en vivo:
                      esta conectado o no, mas alla de que el canal este activo. */}
                  {channel.provider === "evolution" && (
                    <div className="mt-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                            channel.connection_status === "connected"
                              ? "bg-green-100 text-green-700"
                              : channel.connection_status === "connecting"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-red-100 text-red-700"
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              channel.connection_status === "connected"
                                ? "bg-green-500"
                                : channel.connection_status === "connecting"
                                  ? "bg-amber-500"
                                  : "bg-red-500"
                            )}
                          />
                          {channel.connection_status === "connected"
                            ? "Conectado"
                            : channel.connection_status === "connecting"
                              ? "Conectando"
                              : "Desconectado"}
                        </span>
                        {/* Un numero conectado solo muestra su QR; uno caido se reconecta
                            (vuelve a preparar SU instancia, no agrega otro numero). */}
                        <button
                          onClick={() =>
                            channel.connection_status === "connected"
                              ? setWhatsappChannel(channel)
                              : handleConnectWhatsapp(channel.id)
                          }
                          disabled={connectingWhatsapp}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium hover:bg-muted disabled:opacity-50"
                        >
                          <QrCode className="h-3 w-3" />
                          {channel.connection_status === "connected"
                            ? "Ver QR"
                            : "Reconectar"}
                        </button>
                      </div>
                      {/* Cerrar la sesion conservando todo: para volver a escanear el QR
                          sin perder conversaciones (Eliminar las borra para siempre). */}
                      {channel.connection_status === "connected" && (
                        <div className="flex justify-end">
                          <button
                            onClick={() => setChannelToDisconnect(channel)}
                            disabled={disconnectingId === channel.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted disabled:opacity-50"
                          >
                            {disconnectingId === channel.id ? "Desconectando…" : "Desconectar"}
                          </button>
                        </div>
                      )}
                      {channel.connection_status === "connected" && <WhatsappCallSettings channelId={channel.id} />}
                      {channel.connection_status === "connected" && <WhatsappHistoryReview channelId={channel.id} />}
                      {channel.connection_status === "connected" && <WhatsappGroupSettings channelId={channel.id} />}
                      <WhatsappSendPace channelId={channel.id} />
                      {channel.connection_status !== "connected" && channel.last_error && (
                        <p className="flex items-start gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{channel.last_error}</span>
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                        channel.is_active
                          ? "bg-green-100 text-green-700"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          channel.is_active
                            ? "bg-green-500"
                            : "bg-disabled-foreground"
                        )}
                      />
                      {channel.is_active ? "Activo" : "Inactivo"}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      Conectado el{" "}
                      {new Date(channel.created_at).toLocaleDateString("es-AR", {
                        timeZone,
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>

                  {(() => {
                    if (channel.provider !== "zernio") return null;
                    const status = importStatusView(channel.inbox_import, (iso) =>
                      new Date(iso).toLocaleDateString("es-AR", { timeZone, day: "numeric", month: "numeric" }),
                    );
                    if (!status) return null;
                    return (
                      <div
                        role="status"
                        className={cn(
                          "mt-3 rounded-md px-2.5 py-1.5 text-[11px]",
                          status.tone === "warning"
                            ? "bg-amber-500/10 text-amber-800 dark:text-amber-300"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        <p className="flex items-start gap-1.5">
                          {status.running && <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin" aria-hidden />}
                          {status.tone === "warning" && <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />}
                          <span>{status.text}</span>
                        </p>
                        {status.detail && <p className="mt-1">{status.detail}</p>}
                        {status.canRetry && (
                          <button
                            type="button"
                            onClick={() => handleRetryImport(channel)}
                            disabled={retryingImportId === channel.id}
                            className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 font-medium text-foreground hover:bg-muted disabled:opacity-50"
                          >
                            <RefreshCw className={cn("h-3 w-3", retryingImportId === channel.id && "animate-spin")} aria-hidden />
                            Reintentar
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {(() => {
                    if (channel.provider === "evolution") return null;
                    const dm = getDmLink(channel.platform as Platform, channel.username);
                    if (!dm.url) return null;
                    return (
                      <div className="mt-3 flex items-center gap-1.5">
                        <Tip asChild content={dm.url}>
                          <a
                            href={dm.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-w-0 flex-1 truncate rounded-md bg-muted px-2.5 py-1 text-[11px] font-mono text-primary-ink hover:underline"
                          >
                            {dm.label}
                          </a>
                        </Tip>
                        <Tip asChild content={copiedId === channel.id ? "¡Copiado!" : "Copiar link de DM"}>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(dm.url!);
                              setCopiedId(channel.id);
                              setTimeout(() => setCopiedId(null), 2000);
                            }}
                            aria-label={copiedId === channel.id ? "¡Copiado!" : "Copiar link de DM"}
                            className={cn(
                              "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors",
                              copiedId === channel.id
                                ? "border-green-200 bg-green-50 text-green-600"
                                : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-muted-foreground"
                            )}
                          >
                            {copiedId === channel.id ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </Tip>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {whatsappChannel && (
        <WhatsAppConnectModal
          channel={whatsappChannel}
          onConnected={handleWhatsappConnected}
          onClose={() => setWhatsappChannel(null)}
        />
      )}

      <ConfirmDialog
        open={!!channelToDelete}
        title="¿Eliminar canal?"
        message={`Esto desconecta a ${channelName(channelToDelete)} del proveedor y borra para siempre sus conversaciones, mensajes, vínculos de contacto y estadísticas en el sistema. No se puede deshacer.${
          channelToDelete?.provider === "evolution"
            ? " Si solo querés volver a escanear el QR, usá «Desconectar»: conserva todo el historial."
            : ""
        }`}
        confirmLabel="Eliminar para siempre"
        cancelLabel="Cancelar"
        destructive
        requireText={channelToDelete ? channelName(channelToDelete) : undefined}
        onConfirm={handleDelete}
        onCancel={() => setChannelToDelete(null)}
      />

      <ConfirmDialog
        open={!!channelToDisconnect}
        title="¿Desconectar este número?"
        message={`Se cierra la sesión de WhatsApp de ${channelName(channelToDisconnect)}. Las conversaciones y los mensajes quedan como están. Para volver, tocá «Reconectar» y escaneá el QR: lo que llegue mientras tanto se recupera solo.`}
        confirmLabel="Desconectar"
        cancelLabel="Cancelar"
        onConfirm={handleDisconnect}
        onCancel={() => setChannelToDisconnect(null)}
      />
    </div>
  );
}

/** El nombre que se muestra de un canal (y el que se escribe para confirmar que se elimina). */
function channelName(channel: Channel | null): string {
  if (!channel) return "este canal";
  return channel.display_name ?? channel.username ?? platformLabel(channel.platform);
}
