/**
 * La visita guardada en el navegador (00541): para seguir donde quedó al volver a abrir el link. Puro, con el
 * almacenamiento inyectado (en el navegador, `localStorage`; en los tests, un mapa).
 *
 * Nunca se le pide un parcial al servidor: lo único que sabe el navegador es lo que escribió ESA persona en ESE
 * navegador. Dura 30 días. Cualquier error (modo privado, cuota llena, JSON roto) se toma como «no hay nada».
 */

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface StoredFormSession {
  sid: string;
  versionId: string;
  answers: Record<string, unknown>;
  stepIndex: number;
  /** Si ya pasó la pantalla de inicio (al volver no se la muestra otra vez). */
  started: boolean;
  savedAt: number;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function sessionKey(slug: string): string {
  return `ssa-form-session:${slug.toLowerCase()}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readFormSession(store: KeyValueStore | null, slug: string, now: number): StoredFormSession | null {
  if (!store) return null;
  try {
    const raw = store.getItem(sessionKey(slug));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const s = parsed as Partial<StoredFormSession>;
    if (typeof s.sid !== "string" || !UUID.test(s.sid)) return null;
    if (typeof s.savedAt !== "number" || now - s.savedAt > SESSION_TTL_MS || s.savedAt > now + 60_000) {
      store.removeItem(sessionKey(slug));
      return null;
    }
    return {
      sid: s.sid,
      versionId: typeof s.versionId === "string" ? s.versionId : "",
      answers: s.answers && typeof s.answers === "object" && !Array.isArray(s.answers) ? (s.answers as Record<string, unknown>) : {},
      stepIndex: typeof s.stepIndex === "number" && s.stepIndex >= 0 ? Math.floor(s.stepIndex) : 0,
      started: s.started === true,
      savedAt: s.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeFormSession(store: KeyValueStore | null, slug: string, session: StoredFormSession): void {
  if (!store) return;
  try {
    store.setItem(sessionKey(slug), JSON.stringify(session));
  } catch {
    // Sin espacio o bloqueado: se sigue sin poder retomar; el servidor igual guardó.
  }
}

export function clearFormSession(store: KeyValueStore | null, slug: string): void {
  if (!store) return;
  try {
    store.removeItem(sessionKey(slug));
  } catch {
    // nada
  }
}

/** ¿Hay algo para retomar? Una visita sin respuestas no muestra «Seguir donde quedaste». */
export function hasResumableAnswers(session: StoredFormSession | null): boolean {
  return !!session && Object.values(session.answers).some((v) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0));
}

/** Lo que se guarda localmente: sin archivos (no se pueden guardar) y sin los ocultos (vuelven a salir de la URL). */
export function answersToStore(answers: Record<string, unknown>, skipKeys: ReadonlySet<string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(answers)) {
    if (skipKeys.has(key)) continue;
    if (value === undefined || value === null || value === "") continue;
    out[key] = value;
  }
  return out;
}
