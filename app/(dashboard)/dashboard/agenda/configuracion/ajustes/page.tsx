import { getPermissionContext } from "@/lib/auth/guards";
import { publicBaseUrl } from "@/lib/public-url";
import { createServiceClient } from "@/lib/supabase/server";
import { getProfileForUser, takenUsernames } from "@/lib/scheduling/data/profiles";
import { getWorkspaceMembers } from "@/lib/workspace-members";
import { suggestUsername } from "@/lib/scheduling/profile";
import { ProfileSettingsView } from "@/components/scheduling/profile-settings-view";
import { BusinessUsernameSection } from "@/components/scheduling/business-username-section";
import { resolveViewerTimezone } from "@/lib/user-timezone";

export const dynamic = "force-dynamic";

/**
 * Configuracion de agenda > Ajustes (F3): el perfil de agenda de la persona.
 * Con `scheduling.manage_others` se puede editar el de otra (`?persona=`),
 * salvo sus cuentas de Google.
 */
export default async function AgendaAjustesPage({ searchParams }: { searchParams: Promise<{ persona?: string }> }) {
  const ctx = await getPermissionContext();
  const params = await searchParams;
  const canManageOthers = ctx.can("scheduling.manage_others");
  const targetUserId = canManageOthers && params.persona ? params.persona : ctx.user.id;

  const [profile, taken, members] = await Promise.all([
    getProfileForUser(ctx.supabase, ctx.workspace.id, targetUserId),
    createServiceClient().then((service) => takenUsernames(service, ctx.workspace.id, targetUserId)),
    canManageOthers ? getWorkspaceMembers(ctx.workspace.id) : Promise.resolve([]),
  ]);

  const meta = (ctx.user.user_metadata ?? {}) as { full_name?: string; name?: string };
  const ownName = meta.full_name ?? meta.name ?? ctx.user.email?.split("@")[0] ?? "";
  // Un perfil nuevo arranca en la zona de quien lo crea; despues es la de su horario de atencion.
  const initialTimezone = await resolveViewerTimezone(ctx.workspace.timezone);
  const isSelf = targetUserId === ctx.user.id;

  return (
    <ProfileSettingsView
      targetUserId={targetUserId}
      isSelf={isSelf}
      canManageOthers={canManageOthers}
      canManageSettings={ctx.can("settings.general")}
      autoCreateFlows={(ctx.workspace as { scheduling_auto_create_flows?: boolean }).scheduling_auto_create_flows !== false}
      members={members.map((m) => ({ userId: m.userId, label: m.name || m.email, username: null }))}
      initial={
        profile
          ? { username: profile.username, displayName: profile.display_name, timezone: profile.timezone, timeFormat: profile.time_format, welcomeMessage: profile.welcome_message ?? "", avatarUrl: profile.avatar_url }
          : { username: suggestUsername(isSelf ? ownName : "", isSelf ? ctx.user.email : null, taken), displayName: isSelf ? ownName : "", timezone: initialTimezone, timeFormat: "24h", welcomeMessage: "", avatarUrl: null }
      }
      exists={Boolean(profile)}
      publicBase={`${publicBaseUrl(ctx.workspace)}/calendario/`}
      businessSection={
        ctx.can("scheduling.team_events") ? (
          <BusinessUsernameSection
            initial={(ctx.workspace as { scheduling_username?: string | null }).scheduling_username ?? null}
            publicBase={`${publicBaseUrl(ctx.workspace)}/calendario/`}
          />
        ) : null
      }
    />
  );
}
