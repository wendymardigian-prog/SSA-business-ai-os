/**
 * Lo que el NAVEGADOR necesita saber de los flujos sin contacto (E15): qué disparadores
 * son sobre una persona del equipo y qué pasos sirven sin contacto. Puro y sin importar el
 * registro (que trae código de servidor). `registry/consistency.test.ts` exige que estas
 * listas digan lo mismo que el registro.
 */
export const MEMBER_TRIGGER_TYPES = [
  "eod_submitted", // @plantilla-quitar(formularios)
  "daily_agenda",
] as const;

/**
 * Los disparadores de SISTEMA (Tirón 2, D1): sin contacto ni persona. El primero es «En una fecha y hora».
 */
export const SYSTEM_TRIGGER_TYPES: readonly string[] = ["scheduled_time"];

export const CONTACT_FREE_NODE_TYPES = [
  "abSplit",
  "branch",
  "complete_task", // @plantilla-quitar(tareas)
  "create_task", // @plantilla-quitar(tareas)
  "delay",
  "goToFlow",
  "httpRequest",
  "notify_team",
  "send_email",
  "send_poll",
  "send_slack",
  "send_to_group",
  "send_whatsapp_number",
  "upsert_contact", // @plantilla-quitar(webhooks)
] as const;

export function isMemberTriggerType(type: unknown): boolean {
  return typeof type === "string" && (MEMBER_TRIGGER_TYPES as readonly string[]).includes(type);
}

/** ¿El flujo de este disparador nunca tiene contacto? (de una persona del equipo o de sistema): la paleta solo ofrece pasos que sirvan sin uno. */
export function isNoContactTriggerType(type: unknown): boolean {
  return typeof type === "string" && (isMemberTriggerType(type) || SYSTEM_TRIGGER_TYPES.includes(type));
}

export function isContactFreeNodeType(type: string): boolean {
  return (CONTACT_FREE_NODE_TYPES as readonly string[]).includes(type);
}
