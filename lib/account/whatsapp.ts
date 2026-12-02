/**
 * El WhatsApp de una persona del equipo, según lo que cargó en Mi cuenta → Perfil (`user_profiles`, 00273). PURO.
 *
 * Una sola regla para todo lo que le escribe a alguien del equipo por WhatsApp: los avisos (`lib/notifications/deliver.ts`)
 * y `{{booking.host_whatsapp}}` de las automatizaciones de agenda (`lib/scheduling/automation/context.ts`).
 * «Mi WhatsApp es el mismo teléfono» usa `phone`; si no, `whatsapp_phone`. Sin perfil, o sin número, `null`.
 */
export interface ProfileWhatsappFields {
  phone?: string | null;
  whatsapp_phone?: string | null;
  whatsapp_same_as_phone?: boolean | null;
}

export function profileWhatsapp(profile: ProfileWhatsappFields | null | undefined): string | null {
  if (!profile) return null;
  const value = profile.whatsapp_same_as_phone ? profile.phone : profile.whatsapp_phone;
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed || null;
}
