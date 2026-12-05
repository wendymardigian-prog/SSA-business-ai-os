/**
 * La ingesta de una conexion de Fathom (F8): trae las llamadas NUEVAS de quien
 * conecto, las vincula a su contacto y su agenda, las guarda y las manda a
 * clasificar. La importacion del historial (`history-import.ts`) usa las mismas
 * piezas (`openFathomRun`, `ingestItems`).
 *
 * Reglas que no se rompen:
 *  - Solo corre si la persona sigue en el equipo y tiene `calls.view`.
 *  - Pagina (`cursor`) y pide solo lo nuevo (`created_after` con 2 h de
 *    solapamiento sobre la marca de agua). Entra TODO lo que ve la conexion
 *    (lo que grabo la persona, lo que le compartieron y lo de su equipo de
 *    Fathom): nadie tiene que cargar con que correo graba. Cada llamada queda a
 *    nombre de quien la grabo si es del equipo, si no de quien conecto
 *    (`attributeRecorder`).
 *  - Presupuesto de 9 pedidos por corrida; si queda trabajo, guarda el cursor y
 *    se REENCOLA a +70 s. La marca de agua solo avanza al terminar una pasada.
 *  - Un 429 o un 5xx NUNCA pasan la conexion a `error`.
 *  - Un 401 fuerza UNA renovacion; si vuelve el 401, la conexion cae y se avisa
 *    a la persona.
 *  - Entra lo que la conexion deja (`settings.ts`): en manual no se consulta nada, y lo que no
 *    cumple las reglas no se guarda ni gasta el pedido de su transcripcion.
 *  - NUNCA crea contactos. La misma llamada dos veces es una sola fila
 *    (unico por `external_id`).
 *  - Una llamada borrada en Fathom no se borra aca.
 *
 * Todo lo que habla con afuera entra por `deps` (`fetchImpl`, `now`): en la
 * corrida de construccion no se llama a Fathom.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/types/database";
import { auditAsWebhook } from "@/lib/audit";
import { countPeople } from "@/lib/calls/classification";
import { computeAutoLink, externalEmailsOf, type BookingCandidate, type ContactCandidate } from "@/lib/calls/linking";
import { membersWithPermission } from "@/lib/calls/notify";
import { enqueueClassify } from "@/lib/calls/queue";
import { findContact } from "@/lib/contacts/find-or-create";
import { BudgetExhausted, getTranscript, listMeetings, secondsBetween, toAttendees, type FathomMeeting } from "./api";
import {
  forceFathomRefresh,
  getFathomAccessToken,
  loadFathomConnection,
  markFathomConnectionError,
  type FathomConnection,
  type FathomDeps,
} from "./auth";
import { FathomError } from "./errors";
import { INITIAL_WINDOW_MS } from "./history-state";
import { CONTINUATION_DELAY_MS, createRequestBudget, type RequestBudget } from "./rate-budget";
import { requeueFathomSync } from "./queue";
import { attributeRecorder, normalizeFathomEmail, teamEmailsOf, type RecorderCandidate } from "./recorder-emails";
import { meetingPassesRules, parseFathomSettings, syncCreatedAfter, type FathomSettings } from "./settings";

/** `calls_deleted_external` (00474) todavía no está en los tipos generados. */
type UntypedDb = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (c: string, v: string) => {
        eq: (c: string, v: string) => {
          in: (c: string, v: string[]) => PromiseLike<{ data: Array<{ external_id: string | null }> | null; error: { message: string } | null }>;
        };
      };
    };
  };
};

type Db = SupabaseClient<Database>;

/** Cuanto se mira hacia atras la primera vez, y cuanto se solapa la marca de agua. */
export { INITIAL_WINDOW_MS };
export const WATERMARK_OVERLAP_MS = 2 * 3600_000;
/** `sync_cursor` = esto significa "estoy a mitad de una pasada, en la primera pagina". */
export const FIRST_PAGE = "start";

export interface IngestDeps extends FathomDeps {
  /** Para los tests: reemplaza la lectura/renovacion del token. */
  tokenProvider?: { get: (connectionId: string) => Promise<string>; force: (connectionId: string) => Promise<string> };
  /** Encola la clasificacion de una llamada nueva. Con `noAi`, no gasta IA: lo importado sin ese pedido. */
  enqueueClassify?: (callId: string, opts?: { noAi?: boolean }) => Promise<void>;
  /** Se llama cuando una llamada nueva queda vinculada a un contacto (L3: dispara `call_linked`). */
  onLinked?: (info: { callId: string; contactId: string; workspaceId: string }) => Promise<void>;
}

export type SyncOutcome = "complete" | "continued" | "rate_limited" | "temporary_error" | "reconnect" | "inactive" | "no_permission" | "manual";

export interface SyncResult {
  outcome: SyncOutcome;
  ingested: number;
  skippedExisting: number;
  /** No cumplian las reglas de la conexion: no se guardaron. */
  skippedByRules?: number;
  requests: number;
  error?: string;
}

const empty = (outcome: SyncOutcome): SyncResult => ({ outcome, ingested: 0, skippedExisting: 0, requests: 0 });

// ── Quien graba ───────────────────────────────────────────────────────────

export async function loadRecorderCandidates(supabase: Db, workspaceId: string): Promise<RecorderCandidate[]> {
  const [{ data: profiles }, { data: rows }] = await Promise.all([
    supabase.rpc("workspace_member_profiles", { p_workspace_id: workspaceId }),
    supabase.from("workspace_members").select("user_id, closer_emails").eq("workspace_id", workspaceId),
  ]);
  const emailByUser = new Map((profiles ?? []).map((p) => [p.user_id, p.email ?? null]));
  return (rows ?? []).map((r) => ({
    userId: r.user_id,
    email: emailByUser.get(r.user_id) ?? null,
    extraEmails: r.closer_emails ?? [],
  }));
}

// ── Candidatos para vincular (dos consultas por llamada) ──────────────────

/** Solo caracteres que pueden ser parte de un correo: este texto va dentro de un filtro `or` de PostgREST. */
function safeEmail(e: string): string | null {
  const n = normalizeFathomEmail(e);
  return n && /^[a-z0-9._%+\-@]+$/.test(n) ? n.replace(/%/g, "") : null;
}

async function loadContactCandidates(supabase: Db, workspaceId: string, emails: string[]): Promise<ContactCandidate[]> {
  const safe = emails.map(safeEmail).filter((e): e is string => !!e).slice(0, 10);
  if (safe.length === 0) return [];
  // La busqueda es la de la regla unica (igualdad exacta del email normalizado, principal o secundario):
  // un "_" o un "%" del correo ya no funcionan como comodin. Con dos contactos por email, gana el mas viejo.
  // Aca no se crea nada: si la busqueda falla, la llamada queda sin vincular (una persona la vincula despues).
  let found: Awaited<ReturnType<typeof findContact>>[];
  try {
    found = await Promise.all(safe.map((email) => findContact(supabase, { workspaceId, identity: { email } })));
  } catch (err) {
    console.error("[fathom] no pude buscar los contactos de la llamada:", err instanceof Error ? err.message : String(err));
    return [];
  }
  const ids = [...new Set(found.map((f) => f.contactId).filter((id): id is string => !!id))];
  if (ids.length === 0) return [];
  const { data } = await supabase
    .from("contacts")
    .select("id, created_at, email, secondary_email")
    .eq("workspace_id", workspaceId)
    .is("deleted_at", null)
    .in("id", ids);
  return (data ?? []) as ContactCandidate[];
}

async function loadBookingCandidates(
  supabase: Db,
  workspaceId: string,
  recordedAt: string,
  contactIds: string[],
  emails: string[],
): Promise<BookingCandidate[]> {
  const safe = emails.map(safeEmail).filter((e): e is string => !!e).slice(0, 10);
  const parts = [
    ...(contactIds.length > 0 ? [`contact_id.in.(${contactIds.join(",")})`] : []),
    ...safe.map((e) => `booker_email.ilike.${e}`),
  ];
  if (parts.length === 0) return [];
  const at = new Date(recordedAt).getTime();
  const { data } = await supabase
    .from("bookings")
    .select("id, contact_id, host_user_id, start_at, created_at, booker_email, status_group")
    .eq("workspace_id", workspaceId)
    .gte("start_at", new Date(at - 4 * 3600_000).toISOString())
    .lte("start_at", new Date(at + 4 * 3600_000).toISOString())
    .or(parts.join(","));
  return (data ?? []) as BookingCandidate[];
}

// ── Abrir una corrida ─────────────────────────────────────────────────────

type RunConnection = FathomConnection & { sync_watermark: string | null; sync_cursor: string | null };

export async function loadFathomSettings(db: Db, connectionId: string): Promise<FathomSettings> {
  const { data } = await db.from("oauth_connections").select("fathom_settings").eq("id", connectionId).maybeSingle();
  return parseFathomSettings(data?.fathom_settings);
}

/** Lo que necesita una corrida contra Fathom, la de cada 10 minutos o la del historial. */
export interface FathomRun {
  connection: RunConnection;
  /** Que importa esta conexion. */
  settings: FathomSettings;
  /** Quien conecto: a su nombre queda lo que no grabo nadie reconocible del equipo. */
  recorderId: string;
  /** Las personas del equipo con sus correos: para saber quien grabo cada llamada. */
  candidates: RecorderCandidate[];
  /** Los correos de todo el equipo: quien tenga uno de estos no es el lead. */
  teamEmails: string[];
  budget: RequestBudget;
  /** Un pedido con UNA renovacion forzada si Fathom contesta 401. */
  withAuth: <T>(fn: (token: string) => Promise<T>) => Promise<T>;
  api: () => { accessToken: string; budget: RequestBudget; fetchImpl?: IngestDeps["fetchImpl"]; now: () => number };
}

export type OpenFathomRun =
  | { ok: true; run: FathomRun }
  | { ok: false; outcome: "inactive" | "no_permission" }
  | { ok: false; outcome: "token_error"; connectionId: string; error: unknown };

export async function openFathomRun(deps: IngestDeps, connectionId: string): Promise<OpenFathomRun> {
  const now = (deps.now ?? (() => new Date()))();
  const db = deps.supabase;

  let connection: RunConnection;
  let settings: FathomSettings;
  try {
    const base = await loadFathomConnection(db, connectionId);
    const { data } = await db.from("oauth_connections").select("sync_watermark, sync_cursor, fathom_settings").eq("id", connectionId).maybeSingle();
    connection = { ...base, sync_watermark: data?.sync_watermark ?? null, sync_cursor: data?.sync_cursor ?? null };
    settings = parseFathomSettings(data?.fathom_settings);
  } catch {
    return { ok: false, outcome: "inactive" };
  }
  if (connection.status !== "active" && connection.status !== "attention") return { ok: false, outcome: "inactive" };

  // La persona ya no esta en el workspace: no se consulta nada.
  const candidates = await loadRecorderCandidates(db, connection.workspace_id);
  const recorder = candidates.find((c) => c.userId === connection.user_id);
  if (!recorder) return { ok: false, outcome: "inactive" };

  // Su rol ya no le deja usar Grabaciones: tampoco. La conexion sigue ahi y vuelve a andar si recupera el permiso.
  const allowed = await membersWithPermission(db, connection.workspace_id, "calls.view");
  if (!allowed.includes(recorder.userId)) return { ok: false, outcome: "no_permission" };


  const tokenFor = deps.tokenProvider ?? { get: (id: string) => getFathomAccessToken(deps, id), force: (id: string) => forceFathomRefresh(deps, id) };
  let accessToken: string;
  try {
    accessToken = await tokenFor.get(connectionId);
  } catch (error) {
    return { ok: false, outcome: "token_error", connectionId, error };
  }

  let retried401 = false;
  async function withAuth<T>(fn: (token: string) => Promise<T>): Promise<T> {
    try {
      return await fn(accessToken);
    } catch (err) {
      if (err instanceof FathomError && err.status === 401 && !retried401) {
        retried401 = true;
        accessToken = await tokenFor.force(connectionId);
        return fn(accessToken);
      }
      throw err;
    }
  }

  const budget = createRequestBudget();
  return {
    ok: true,
    run: {
      connection,
      settings,
      recorderId: recorder.userId,
      candidates,
      teamEmails: cleanTeamEmails(candidates, connection.account_label),
      budget,
      withAuth,
      api: () => ({ accessToken, budget, fetchImpl: deps.fetchImpl, now: () => now.getTime() }),
    },
  };
}

/** Los correos del equipo, mas el de la cuenta de Fathom si la conexion lo sabe (casi nunca: `/users/me` no esta documentado). */
function cleanTeamEmails(candidates: RecorderCandidate[], accountLabel: string | null): string[] {
  const label = normalizeFathomEmail(accountLabel);
  return [...new Set([...teamEmailsOf(candidates), ...(label ? [label] : [])])];
}

/** Lo que va saliendo de una corrida. Se suma aca para no perderlo si la corrida se corta a mitad de una pagina. */
export type IngestTally = Pick<SyncResult, "ingested" | "skippedExisting" | "skippedByRules">;

/**
 * Guarda las reuniones de una pagina que grabo esa persona y todavia no estan.
 * Cada transcripcion es un pedido y cuesta del presupuesto: si se acaba, lanza
 * `BudgetExhausted` y lo que ya entro queda en `tally`.
 */
export async function ingestItems(
  deps: IngestDeps,
  run: FathomRun,
  items: FathomMeeting[],
  tally: IngestTally,
  opts: { history?: boolean; classifyAi?: boolean } = {},
): Promise<void> {
  const db = deps.supabase;

  // Entra todo lo que ve la conexion, salvo lo que no cumple sus reglas.
  const mine: Array<{ m: FathomMeeting; externalId: string }> = [];
  for (const m of items) {
    if (m.recording_id === null || m.recording_id === undefined || m.recording_id === "") continue; // sin id no se puede guardar
    // Antes de pedir la transcripcion: lo que no cumple las reglas no gasta un pedido a Fathom.
    const passes = meetingPassesRules(run.settings, {
      title: m.meeting_title || m.title || null,
      durationSeconds: secondsBetween(m.recording_start_time, m.recording_end_time),
      attendees: toAttendees(m.calendar_invitees),
      recorderEmail: normalizeFathomEmail(m.recorded_by?.email),
      teamEmails: run.teamEmails,
    });
    if (!passes) { tally.skippedByRules = (tally.skippedByRules ?? 0) + 1; continue; }
    mine.push({ m, externalId: String(m.recording_id) });
  }

  // Cuales ya existen: una consulta por pagina, no una por reunion.
  const known = new Set<string>();
  if (mine.length > 0) {
    const { data: existing } = await db
      .from("calls")
      .select("external_id")
      .eq("workspace_id", run.connection.workspace_id)
      .eq("source", "fathom")
      .in("external_id", mine.map((x) => x.externalId));
    for (const row of existing ?? []) if (row.external_id) known.add(row.external_id);
    // Las que una persona eliminó a mano (Papelera, 00474) no vuelven a entrar: ni al sincronizar ni al importar
    // el historial. Si la consulta falla, no se trae nada de esta página (mejor esperar a la próxima que revivir
    // una grabación eliminada).
    const { data: removed, error: removedError } = await (db as unknown as UntypedDb)
      .from("calls_deleted_external")
      .select("external_id")
      .eq("workspace_id", run.connection.workspace_id)
      .eq("source", "fathom")
      .in("external_id", mine.map((x) => x.externalId));
    if (removedError) {
      console.error("[fathom] no pude leer las grabaciones eliminadas:", removedError.message);
      for (const item of mine) known.add(item.externalId);
    }
    for (const row of removed ?? []) if (row.external_id) known.add(row.external_id);
  }

  for (const item of mine) {
    if (known.has(item.externalId)) { tally.skippedExisting++; continue; }
    const transcript = await run.withAuth(() => getTranscript(run.api(), item.m.recording_id as number | string));
    const created = await saveCall(deps, run, item.m, item.externalId, transcript, opts.history === true, opts.classifyAi === true);
    if (created === "created") tally.ingested++;
    else tally.skippedExisting++;
  }
}

// ── La corrida ────────────────────────────────────────────────────────────

export async function syncFathomConnection(deps: IngestDeps, connectionId: string): Promise<SyncResult> {
  const clock = deps.now ?? (() => new Date());
  const now = clock();
  const db = deps.supabase;

  // En manual no se pide nada, ni siquiera un token: las llamadas entran con Importar.
  if ((await loadFathomSettings(db, connectionId)).mode === "manual") return empty("manual");

  const result = empty("complete");
  const opened = await openFathomRun(deps, connectionId);
  if (!opened.ok) {
    if (opened.outcome === "token_error") return failWithoutToken(db, connectionId, opened.error, result);
    return empty(opened.outcome);
  }
  const { run } = opened;
  const { connection, budget } = run;

  // El estado de la pasada: la pagina que se esta leyendo (null = la primera).
  let pageCursor: string | null = connection.sync_cursor && connection.sync_cursor !== FIRST_PAGE ? connection.sync_cursor : null;
  let maxCreated: string | null = null;

  const createdAfter = syncCreatedAfter(run.settings, connection.sync_watermark, now, { overlapMs: WATERMARK_OVERLAP_MS, initialMs: INITIAL_WINDOW_MS });

  // Si ni siquiera se pudo leer una pagina, no hay pasada a medias que recordar.
  let progressed = false;
  const saveProgress = async (extra: { sync_last_error?: string | null } = {}) => {
    await db
      .from("oauth_connections")
      .update({ ...(progressed ? { sync_cursor: pageCursor ?? FIRST_PAGE } : {}), ...extra })
      .eq("id", connectionId);
  };

  try {
    for (;;) {
      const page = await run.withAuth(() => listMeetings(run.api(), { createdAfter, cursor: pageCursor }));
      progressed = true;

      for (const m of page.items) if (m.created_at && (!maxCreated || m.created_at > maxCreated)) maxCreated = m.created_at;

      await ingestItems(deps, run, page.items, result);
      result.requests = budget.used;

      if (!page.nextCursor) break;
      pageCursor = page.nextCursor;
    }
  } catch (err) {
    result.requests = budget.used;
    return handleRunError(deps, connection, err, result, pageCursor, saveProgress);
  }

  // Pasada completa: ahora si avanza la marca de agua.
  const watermark = [connection.sync_watermark, maxCreated].filter((x): x is string => !!x).sort().pop() ?? null;
  await db
    .from("oauth_connections")
    .update({ sync_cursor: null, sync_watermark: watermark, last_synced_at: now.toISOString(), sync_last_error: null })
    .eq("id", connectionId);
  result.requests = budget.used;
  return { ...result, outcome: "complete" };
}

// ── Guardar una llamada ───────────────────────────────────────────────────

async function saveCall(
  deps: IngestDeps,
  run: FathomRun,
  m: FathomMeeting,
  externalId: string,
  transcript: Awaited<ReturnType<typeof getTranscript>>,
  history: boolean,
  classifyAi: boolean,
): Promise<"created" | "exists"> {
  const db = deps.supabase;
  const now = (deps.now ?? (() => new Date()))();
  const { connection, teamEmails } = run;
  const attendees = toAttendees(m.calendar_invitees);
  const recordedAt = m.recording_start_time ?? m.created_at ?? now.toISOString();
  const recorderEmail = normalizeFathomEmail(m.recorded_by?.email);
  // A nombre de quien la grabo si es del equipo; si no, de quien conecto.
  const recorderId = attributeRecorder(recorderEmail, run.candidates, run.recorderId);

  const external = externalEmailsOf(attendees, { teamEmails, recorderEmail });
  const contacts = await loadContactCandidates(db, connection.workspace_id, external);
  const bookings = await loadBookingCandidates(db, connection.workspace_id, recordedAt, contacts.map((c) => c.id), external);
  const link = computeAutoLink({ recordedAt, recorderUserId: recorderId, attendees, teamEmails, recorderEmail }, contacts, bookings);

  const counts = countPeople(attendees, transcript);
  const { data, error } = await db
    .from("calls")
    .insert({
      workspace_id: connection.workspace_id,
      source: "fathom",
      external_id: externalId,
      connection_id: connection.id,
      title: m.meeting_title || m.title || "Reunión",
      fathom_url: m.url ?? null,
      share_url: m.share_url ?? null,
      recorded_at: recordedAt,
      scheduled_start_at: m.scheduled_start_time ?? null,
      scheduled_end_at: m.scheduled_end_time ?? null,
      duration_seconds: secondsBetween(m.recording_start_time, m.recording_end_time),
      recorded_by_email: recorderEmail,
      recorded_by_user_id: recorderId,
      imported_from_history: history,
      attendees,
      transcript,
      transcript_language: m.transcript_language ?? null,
      participants_count: counts.participants,
      speakers_count: counts.speakers,
      people_count: counts.people,
      contact_id: link.contact_id,
      booking_id: link.booking_id,
      link_method: link.link_method,
      analysis_status: "classifying",
      // La reunion SIN la transcripcion (esa va en su columna): nunca audio ni video.
      raw_payload: m as unknown as Json,
    })
    .select("id")
    .single();

  if (error) {
    if ((error as { code?: string }).code === "23505") return "exists"; // otra conexion la trajo primero
    throw new FathomError("No pude guardar una llamada", "temporary", null, "insert_failed");
  }
  const callId = (data as { id: string }).id;

  // Lo que sigue nunca tumba la ingesta: la llamada ya esta guardada.
  try {
    await auditAsWebhook({
      supabase: db as never,
      workspaceId: connection.workspace_id,
      entityType: "call",
      entityId: callId,
      action: "call.ingested",
      metadata: { source: "fathom", link_method: link.link_method, lines: transcript.length, ...(history ? { history: true } : {}) },
      label: "Fathom",
    });
    // Lo importado no gasta IA salvo que la persona lo haya pedido: el vinculo, las reglas y el area por defecto siguen.
    const noAi = history && !classifyAi;
    await (deps.enqueueClassify ?? ((id: string, o?: { noAi?: boolean }) => enqueueClassify(db, id, now, o)))(callId, noAi ? { noAi } : undefined);
    // Lo importado del historial es historia: no dispara `call_linked`.
    if (!history && link.contact_id && deps.onLinked) await deps.onLinked({ callId, contactId: link.contact_id, workspaceId: connection.workspace_id });
  } catch (err) {
    console.error("[fathom] la llamada se guardó pero falló un paso posterior:", err instanceof Error ? err.message : "error");
  }
  return "created";
}

// ── Errores ───────────────────────────────────────────────────────────────

async function failWithoutToken(db: Db, connectionId: string, err: unknown, result: SyncResult): Promise<SyncResult> {
  if (err instanceof FathomError && err.kind === "permanent") {
    // `getFathomAccessToken` ya la dejo en error y avisó a la persona.
    return { ...result, outcome: "reconnect", error: err.message };
  }
  const message = err instanceof Error ? err.message : "Fathom no respondió";
  await db.from("oauth_connections").update({ sync_last_error: message }).eq("id", connectionId);
  return { ...result, outcome: "temporary_error", error: message };
}

async function handleRunError(
  deps: IngestDeps,
  connection: FathomConnection,
  err: unknown,
  result: SyncResult,
  pageCursor: string | null,
  saveProgress: (extra?: { sync_last_error?: string | null }) => Promise<void>,
): Promise<SyncResult> {
  const db = deps.supabase;
  const now = (deps.now ?? (() => new Date()))();

  // Se agoto el presupuesto: se guarda donde quedo y se sigue en 70 s.
  if (err instanceof BudgetExhausted) {
    await saveProgress({ sync_last_error: null });
    await requeueFathomSync(db, connection.id, CONTINUATION_DELAY_MS, now);
    return { ...result, outcome: "continued" };
  }

  if (err instanceof FathomError) {
    // Un 401 que sobrevivio a la renovacion forzada: el acceso se perdio.
    if (err.status === 401) {
      await markFathomConnectionError(db, connection, "Fathom cortó el acceso (el permiso se revocó o venció): hay que reconectar");
      return { ...result, outcome: "reconnect", error: err.message };
    }
    if (err.status === 429) {
      await saveProgress({ sync_last_error: "Fathom pidió esperar" });
      await requeueFathomSync(db, connection.id, err.retryAfterMs ?? CONTINUATION_DELAY_MS, now);
      return { ...result, outcome: "rate_limited", error: err.message };
    }
    // 5xx, red u otro error: la conexion sigue activa y reintenta la proxima vuelta del cron.
    await saveProgress({ sync_last_error: err.message });
    return { ...result, outcome: "temporary_error", error: err.message };
  }

  const message = err instanceof Error ? err.message : "Error desconocido";
  console.error("[fathom] fallo inesperado en la ingesta:", message);
  await saveProgress({ sync_last_error: "Falló la consulta a Fathom" });
  return { ...result, outcome: "temporary_error", error: message };
}

// Se re-exporta para el handler.
export type { FathomDeps };
