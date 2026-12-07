import type { ProviderDefinition } from "@/lib/integrations/providers";
import { MAX_WHATSAPP_NUMBERS } from "@/lib/whatsapp-numbers";
import type { AdAccount } from "@/lib/meta/accounts";
import { MetaAccountsFooter } from "./meta-accounts-footer";
import { GoogleAccountsPanel } from "./google-accounts-panel";
import type { GoogleServicesSummary } from "./types";
import { PublisherDefaults, type SocialAccountRow } from "./publisher-defaults";
import { ChannelsPanel, type Channel } from "@/components/channels/channels-panel";

/** A donde vuelve el OAuth de un canal conectado desde la pestaña Cuentas de Zernio. */
const ZERNIO_ACCOUNTS_HREF = "/dashboard/settings/integrations/zernio?tab=cuentas";

/**
 * La pestaña Cuentas del detalle (G5): lo que antes eran los `extraFooter`
 * del modal, mas el selector de publicador por defecto (G7). Cada proveedor
 * tiene el suyo; los que no tienen nada que mostrar (resend, las de IA) ni
 * siquiera llegan aca (ver `hasAccountsTab`).
 */
export function hasAccountsTab(providerId: string): boolean {
  return ["zernio", "evolution", "postproxy", "linkedin", "threads", "google", "meta"].includes(providerId);
}

export function AccountsTab({
  provider,
  channels,
  metaAccounts,
  metaIgUsername,
  calendarPeople,
  google,
  googleCredentialsReady,
  socialAccounts,
}: {
  provider: ProviderDefinition;
  /** Los canales del workspace (las filas completas): "cuentas" y "canales" son lo mismo. */
  channels: Channel[];
  metaAccounts: AdAccount[];
  metaIgUsername: string | null;
  calendarPeople: number;
  /** Google (00374): sus canales de YouTube y su Drive. */
  google?: GoogleServicesSummary;
  /** Client ID y Secret de Google guardados. */
  googleCredentialsReady: boolean;
  socialAccounts: SocialAccountRow[];
}) {
  if (provider.id === "zernio") {
    return (
      <div className="space-y-8">
        <ChannelsPanel channels={channels} provider="zernio" returnTo={ZERNIO_ACCOUNTS_HREF} />
        <div className="max-w-lg">
          <p className="text-sm font-medium">Por donde publica cada cuenta</p>
          <div className="mt-2">
            <PublisherDefaults accounts={socialAccounts} />
          </div>
        </div>
      </div>
    );
  }

  if (provider.id === "evolution") {
    // El mismo panel que en Zernio, filtrado a WhatsApp: tarjeta con su estado
    // en vivo (connected / connecting / desconectado) y el QR para vincular.
    return (
      <div className="space-y-3">
        <ChannelsPanel channels={channels} provider="evolution" returnTo="/dashboard/settings/integrations/evolution?tab=cuentas" />
        <p className="max-w-lg text-[11px] text-muted-foreground">
          Podés conectar hasta {MAX_WHATSAPP_NUMBERS} números de WhatsApp en este negocio, todos con el mismo
          servidor de Evolution.
        </p>
      </div>
    );
  }

  if (provider.id === "meta") {
    return (
      <div className="max-w-lg">
        <MetaAccountsFooter accounts={metaAccounts} igUsername={metaIgUsername} />
      </div>
    );
  }

  if (provider.id === "google") {
    return (
      <div className="max-w-xl space-y-8">
        <GoogleAccountsPanel google={google} calendarPeople={calendarPeople} credentialsReady={googleCredentialsReady} />
        <div>
          <p className="text-sm font-medium">Por donde publica cada canal de YouTube</p>
          <div className="mt-2">
            <PublisherDefaults accounts={socialAccounts} />
          </div>
        </div>
      </div>
    );
  }

  if (provider.id === "postproxy" || provider.id === "linkedin" || provider.id === "threads") {
    return (
      <div className="max-w-lg">
        <PublisherDefaults accounts={socialAccounts} />
      </div>
    );
  }

  return null;
}
