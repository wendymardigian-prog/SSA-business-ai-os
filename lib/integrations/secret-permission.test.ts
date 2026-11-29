/**
 * Paridad TypeScript ↔ SQL del permiso de cada secreto (00539).
 *
 * `private.secret_manage_key` no puede leer el catálogo de integraciones: la lista de secretos de
 * los canales vive COPIADA en la migración. Si se suma un canal (o un secreto a uno) y no se
 * actualiza la base, una persona con «Administrar canales» vería el botón y la base le diría que no
 * (o al revés). El test lee la ÚLTIMA definición de la función en `supabase/migrations/`.
 */
import { describe, expect, it } from "vitest";
import { lastFunctionDefinition } from "@/lib/test-utils/migrations";
import { SECRET_NAMES, oauthSecretName } from "@/lib/secret-names";
import { CHANNEL_SECRET_NAMES, secretManageKey } from "@/lib/integrations/secret-permission";

function sqlChannelSecrets(): { file: string; names: string[] } {
  const def = lastFunctionDefinition("private.secret_manage_key");
  const m = def?.sql.match(/ARRAY\s*\[([\s\S]*?)\]/);
  if (!def || !m) throw new Error("No encontré private.secret_manage_key() en supabase/migrations/");
  return { file: def.file, names: [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) };
}

describe("permiso de cada secreto (TypeScript ↔ SQL)", () => {
  it("la lista de la base es exactamente la de los canales visibles del catálogo", () => {
    const { file, names } = sqlChannelSecrets();
    expect([...names].sort(), `última definición: ${file}`).toEqual([...CHANNEL_SECRET_NAMES].sort());
  });

  it("los canales piden channels.manage", () => {
    expect(secretManageKey(SECRET_NAMES.zernioApiKey)).toBe("channels.manage");
    expect(secretManageKey(SECRET_NAMES.zernioWebhookSecret)).toBe("channels.manage");
    expect(secretManageKey(SECRET_NAMES.evolutionApiKey)).toBe("channels.manage");
    expect(secretManageKey(SECRET_NAMES.evolutionWebhookToken)).toBe("channels.manage");
  });

  it("el resto (y lo desconocido) pide integrations.manage", () => {
    expect(secretManageKey(SECRET_NAMES.openaiApiKey)).toBe("integrations.manage");
    expect(secretManageKey(SECRET_NAMES.resendApiKey)).toBe("integrations.manage");
    // La firma del webhook de Resend es de la tarjeta Resend (negocio), no del canal viejo oculto.
    expect(secretManageKey(SECRET_NAMES.resendWebhookSecret)).toBe("integrations.manage");
    expect(secretManageKey(oauthSecretName("oauth_x", "access_token"))).toBe("integrations.manage");
    expect(secretManageKey("zz_desconocido")).toBe("integrations.manage");
  });
});
