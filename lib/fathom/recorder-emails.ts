/**
 * Quien del equipo grabo cada reunion de Fathom. Puro.
 *
 * La conexion trae TODO lo que su cuenta de Fathom puede ver (lo que grabo la
 * persona, lo que le compartieron y lo de su equipo de Fathom): no se le pide a
 * nadie que escriba con que correo graba. Fathom no dice de quien es la cuenta
 * conectada (`/users/me` no esta documentado), asi que cada reunion queda a nombre
 * de la persona del equipo cuyo correo coincide con el de quien la grabo (el de su
 * cuenta del sistema o uno de `workspace_members.closer_emails`, que ya no se pide
 * en pantalla pero se sigue usando) y, si ninguno coincide, a nombre de quien conecto.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Un correo normalizado (sin espacios, en minuscula), o null si no es un correo. */
export function normalizeFathomEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const e = raw.replace(/\s+/g, "").toLowerCase();
  return EMAIL_RE.test(e) ? e : null;
}

/** Los correos validos y sin repetir de una lista cualquiera. */
export function cleanRecorderEmails(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const x of raw) {
    const e = normalizeFathomEmail(x);
    if (e && !out.includes(e)) out.push(e);
  }
  return out;
}

export interface RecorderCandidate {
  userId: string;
  /** El correo de la cuenta (auth.users). */
  email: string | null;
  /** Otros correos de la persona (`workspace_members.closer_emails`). */
  extraEmails: string[];
}

/** Los correos de todo el equipo: una persona con uno de estos en la reunion no es el lead. */
export function teamEmailsOf(candidates: RecorderCandidate[]): string[] {
  return cleanRecorderEmails(candidates.flatMap((c) => [c.email, ...c.extraEmails]));
}

/**
 * A nombre de quien queda una reunion: la persona del equipo que la grabo, si se la
 * reconoce por su correo; si no (alguien de afuera, sin correo, o un correo que no
 * es de nadie del equipo), quien conecto. Si el correo es de mas de una persona,
 * gana quien conecto cuando es una de ellas; si no, la primera.
 */
export function attributeRecorder(recorderEmail: unknown, candidates: RecorderCandidate[], connectorUserId: string): string {
  const email = normalizeFathomEmail(recorderEmail);
  if (!email) return connectorUserId;
  const owners = candidates.filter((c) => cleanRecorderEmails([c.email, ...c.extraEmails]).includes(email));
  if (owners.length === 0) return connectorUserId;
  return owners.some((c) => c.userId === connectorUserId) ? connectorUserId : owners[0].userId;
}
