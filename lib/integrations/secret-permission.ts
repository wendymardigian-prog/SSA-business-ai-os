/**
 * Qué permiso hace falta para guardar o borrar cada secreto de Vault (00539).
 *
 * Gemela de `private.secret_manage_key` en la base: los secretos de los canales VISIBLES (Zernio y
 * Evolution) piden `channels.manage`; cualquier otro, `integrations.manage`. Es la misma división
 * que usa la pantalla (`sectionOfProvider`), así que nadie puede tocar por la base una clave que la
 * pantalla no le deja tocar. `secret-permission.test.ts` compara esta lista con la de la migración.
 *
 * Owner, Admin y el servidor pasan siempre (lo decide la base, no esta función).
 */
import { getVisibleProvider, secretFieldsOf } from "@/lib/integrations/providers";
import { CHANNEL_PROVIDER_IDS } from "@/lib/integrations/sections";

/** Los secretos de los proveedores-canal que se muestran en el catálogo. */
export const CHANNEL_SECRET_NAMES: readonly string[] = [
  ...new Set(
    CHANNEL_PROVIDER_IDS.flatMap((id) => {
      const provider = getVisibleProvider(id);
      return provider ? secretFieldsOf(provider).map((field) => field.secretName) : [];
    }),
  ),
];

export type SecretManageKey = "channels.manage" | "integrations.manage";

/** El permiso que pide la base para guardar o borrar ese secreto. */
export function secretManageKey(name: string): SecretManageKey {
  return CHANNEL_SECRET_NAMES.includes(name) ? "channels.manage" : "integrations.manage";
}
