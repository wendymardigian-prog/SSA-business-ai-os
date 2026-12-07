/**
 * La clave y el id EN ZERNIO de una cuenta social (Instagram o TikTok).
 *
 * Lo usan la sincronizacion de cada noche y la importacion del historial: los dos
 * leen la misma cuenta por el mismo camino. Nunca lanza por una cuenta mal
 * conectada: devuelve el motivo en palabras.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { getZernioApiKey } from "@/lib/integrations/zernio-key";

type Db = SupabaseClient<Database>;

export type ZernioAccountAccess =
  | { ok: true; apiKey: string; accountId: string }
  | { ok: false; warning: string };

export async function zernioAccountAccess(
  supabase: Db,
  account: { workspace_id: string; external_id: string | null; channel_id: string | null },
): Promise<ZernioAccountAccess> {
  const key = await getZernioApiKey(account.workspace_id, { supabase: supabase as never });
  if (!key) return { ok: false, warning: "Falta la clave de Zernio" };

  // El id de la cuenta EN ZERNIO vive en el canal de la bandeja; para
  // TikTok, que no conversa, es el external_id de la cuenta social.
  let zernioAccountId = account.external_id;
  if (account.channel_id) {
    const { data: channel } = await supabase
      .from("channels")
      .select("late_account_id")
      .eq("id", account.channel_id)
      .maybeSingle();
    zernioAccountId = channel?.late_account_id ?? zernioAccountId;
  }
  if (!zernioAccountId) return { ok: false, warning: "La cuenta no tiene id de Zernio" };

  return { ok: true, apiKey: key, accountId: zernioAccountId };
}
