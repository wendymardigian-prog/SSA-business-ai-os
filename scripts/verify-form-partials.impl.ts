/**
 * Respuestas parciales y «Formulario sin terminar» (00541) contra la base real.
 *
 * Prueba lo que Vitest no puede: la RLS de `form_partial_responses`, el guardado real (con sus puertos reales), que
 * una visita que ya envió no se vuelve a escribir, el chequeo de abandono (contacto, toque, «Sin suscribir», un solo
 * evento), el interruptor de contactos apagado, la cancelación de la recuperación al terminar, la fusión de
 * contactos, la presentación en `get_public_form` y que las funciones protegidas no cambiaron.
 *
 * Crea todo con prefijo `zz-test-` y lo borra al terminar. No correrlo en paralelo con otro verify-*.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { runCleanup } from "./test-cleanup.mjs";
import { dbTargetArgs } from "./lib/db-target.mjs";
import { checkProtectedFunctions } from "./protected-functions.mjs";
import type { Database, Json } from "../lib/types/database";
import { createPartialPorts } from "../lib/forms/server-ports";
import { savePartial } from "../lib/forms/partial-save";
import { completePartial, runAbandonCheck } from "../lib/forms/partial-abandon";
import { newField, type FormField } from "../lib/forms/fields";

const env = Object.fromEntries(
  readFileSync(".env", "utf8")
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith("#") && l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
process.env.RATE_LIMIT_SALT ??= env.RATE_LIMIT_SALT || env.CRON_SECRET || "zz-test-sal";

const URL = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const svc = createClient<Database>(URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) as SupabaseClient<Database>;

let failures = 0;
const ok = (m: string) => console.log("  ok  ", m);
const fail = (m: string, extra?: string) => {
  console.error("  FALLA", m, extra ? `\n        ${extra}` : "");
  failures++;
};
const check = (cond: unknown, m: string, extra?: string) => (cond ? ok(m) : fail(m, extra));

function sql(query: string): Array<Record<string, unknown>> {
  const out = execFileSync("supabase", ["db", "query", ...dbTargetArgs(), query], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return (JSON.parse(out).rows ?? []) as Array<Record<string, unknown>>;
}

async function makeUser(tag: string) {
  const email = `zz-test-${tag}-${Date.now()}@example.test`;
  const password = randomUUID();
  const { data, error } = await svc.auth.admin.createUser({ app_metadata: { ssa_create_workspace: true }, email, password, email_confirm: true });
  if (error) throw new Error(`no pude crear usuario ${tag}: ${error.message}`);
  const client = createClient<Database>(URL, ANON, { auth: { persistSession: false } }) as SupabaseClient<Database>;
  const { error: e } = await client.auth.signInWithPassword({ email, password });
  if (e) throw new Error(`no pude loguear ${tag}: ${e.message}`);
  return { id: data.user.id, client };
}

const usedLimitKeys = new Set<string>();
const field = (type: Parameters<typeof newField>[0], key: string, extra: Partial<FormField> = {}): FormField => ({ ...newField(type, key, key), ...extra });
let ip = 40;

try {
  console.log("\n— Preparación —");
  const { data: ws, error: wsErr } = await svc.from("workspaces").insert({ name: "zz-test-partials", slug: `zz-test-partials-${Date.now()}`, timezone: "America/Costa_Rica" }).select("id").single();
  if (wsErr || !ws) throw new Error(`no pude crear el workspace: ${wsErr?.message}`);
  const owner = await makeUser("partials-owner");
  const member = await makeUser("partials-member");
  await svc.from("workspace_members").insert([
    { workspace_id: ws.id, user_id: owner.id, role: "owner" },
    { workspace_id: ws.id, user_id: member.id, role: "member" },
  ]);

  const fields: FormField[] = [field("short_text", "nombre", { required: true, label: "Nombre" }), field("email", "email", { required: true, label: "Email" }), field("long_text", "objetivo")];
  const contactConfig = { mode: "create_or_link", update: "fill_empty", map: [{ fieldKey: "nombre", target: "contact.display_name" }, { fieldKey: "email", target: "contact.email" }] };
  const slug = `zz-test-parcial-${Date.now()}`;
  const { data: form } = await svc
    .from("forms")
    .insert({
      workspace_id: ws.id,
      name: "zz-test parcial",
      type: "custom",
      slug,
      draft_definition: { fields } as unknown as Json,
      contact_config: contactConfig as unknown as Json,
      design: { title: "Prueba", layout: "steps", welcome: { enabled: true, buttonLabel: "Arrancar", imagePath: "../../no" } } as unknown as Json,
      created_by: owner.id,
    })
    .select("id")
    .single();
  const { data: version } = await svc.from("form_versions").insert({ workspace_id: ws.id, form_id: form!.id, version_number: 1, definition: { fields } as unknown as Json }).select("id").single();
  await svc.from("forms").update({ current_version_id: version!.id, status: "published" }).eq("id", form!.id);

  console.log("\n— La presentación en get_public_form —");
  const { data: pub } = await svc.rpc("get_public_form", { p_slug: slug });
  const design = (pub as { design?: { layout?: string; welcome?: { enabled?: boolean; buttonLabel?: string; imagePath?: string } } }).design;
  check(design?.layout === "steps", "devuelve el formato «steps»");
  check(design?.welcome?.buttonLabel === "Arrancar" && design?.welcome?.enabled === true, "devuelve la pantalla de inicio");
  check(design?.welcome?.imagePath === undefined, "una ruta de imagen rara no sale");

  console.log("\n— Guardar lo parcial —");
  const real = createPartialPorts(svc);
  const ports = { ...real, limit: async (spec: Parameters<typeof real.limit>[0]) => (usedLimitKeys.add(spec.key), real.limit(spec)) };
  const sid = randomUUID();
  const attribution = { utm_source: "instagram", utm_campaign: "lanzamiento", entry_url: "https://ejemplo.test/?utm_source=instagram&utm_campaign=lanzamiento&ref=podcast" };
  const first = await savePartial(ports, { slug, ip: `198.51.100.${ip++}`, userAgent: "verify", cookieHeader: null, payload: { session_id: sid, version_id: version!.id, answers: { nombre: "Ana Parcial" }, attribution } });
  check(first.status === 204 && first.result === "saved", "se guarda la primera respuesta", JSON.stringify(first));
  const second = await savePartial(ports, { slug, ip: `198.51.100.${ip++}`, userAgent: "verify", cookieHeader: null, payload: { session_id: sid, version_id: version!.id, answers: { nombre: "Ana Parcial", email: "zz-test-parcial@example.test" }, last_field_key: "email", attribution } });
  check(second.result === "saved", "el segundo guardado de la misma visita también");
  const { data: rows } = await svc.from("form_partial_responses").select("id, answers, answered_count, last_field_key, attribution, status").eq("form_id", form!.id);
  check(rows?.length === 1, "una sola fila por visita", `hay ${rows?.length}`);
  const row = rows![0];
  check(row.answered_count === 2 && row.last_field_key === "email", "con las dos respuestas y la última pregunta");
  check(String((row.attribution as Record<string, unknown>).entry_url ?? "").includes("ref=podcast"), "guarda la URL de entrada con todos sus parámetros");
  const { data: jobs } = await svc.from("scheduled_jobs").select("id, run_at").eq("dedupe_key", `form_partial_abandon:${row.id}`).eq("status", "pending");
  check(jobs?.length === 1, "agenda UN chequeo de sin terminar (aunque se guardó dos veces)", `hay ${jobs?.length}`);

  console.log("\n— Quién ve una incompleta —");
  const { data: asOwner } = await owner.client.from("form_partial_responses").select("id").eq("form_id", form!.id);
  check(asOwner?.length === 1, "el Owner la ve");
  const { data: asMember } = await member.client.from("form_partial_responses").select("id").eq("form_id", form!.id);
  check((asMember ?? []).length === 0, "un Member no ve una incompleta sin contacto");
  const { error: memberInsert } = await member.client.from("form_partial_responses").insert({ workspace_id: ws.id, form_id: form!.id, session_id: randomUUID() });
  check(!!memberInsert, "nadie la escribe desde el navegador");
  const anon = createClient<Database>(URL, ANON, { auth: { persistSession: false } });
  const { data: anonRows } = await anon.from("form_partial_responses").select("id");
  check((anonRows ?? []).length === 0, "anon no lee nada");

  console.log("\n— Sin terminar —");
  const early = await runAbandonCheck(svc, row.id);
  check(early === "rescheduled", "antes de tiempo se reagenda", early);
  await svc.from("form_partial_responses").update({ updated_at: new Date(Date.now() - 2 * 3600_000).toISOString() }).eq("id", row.id);
  const result = await runAbandonCheck(svc, row.id);
  check(result === "abandoned_with_contact", "pasado el tiempo, se da por abandonada con contacto", result);
  const { data: after } = await svc.from("form_partial_responses").select("status, contact_id, contact_created, abandon_event_id").eq("id", row.id).single();
  check(after?.status === "abandoned" && !!after.contact_id && after.contact_created, "queda abandonada con su contacto nuevo");
  const { data: contact } = await svc.from("contacts").select("display_name, email, email_status").eq("id", after!.contact_id!).single();
  check(contact?.email === "zz-test-parcial@example.test" && contact.display_name === "Ana Parcial", "el contacto tiene el nombre y el email del mapeo");
  check(contact?.email_status === "not_subscribed", "un contacto nuevo queda «Sin suscribir»", contact?.email_status ?? "");
  const { data: touch } = await svc.from("contact_touches").select("entry_url").eq("contact_id", after!.contact_id!).eq("dedupe_key", `form_partial:${row.id}`);
  check(touch?.length === 1 && String(touch[0].entry_url ?? "").includes("ref=podcast"), "anota el toque con la URL de entrada");
  const { data: events } = await svc.from("automation_events").select("id").eq("event_type", "form_abandoned").eq("contact_id", after!.contact_id!);
  check(events?.length === 1 && events[0].id === after!.abandon_event_id, "emite form_abandoned una vez y lo guarda en la fila");
  const again = await runAbandonCheck(svc, row.id);
  check(again === "skipped", "un segundo chequeo no hace nada", again);
  const { data: events2 } = await svc.from("automation_events").select("id").eq("event_type", "form_abandoned").eq("contact_id", after!.contact_id!);
  check(events2?.length === 1, "sigue habiendo un solo evento");

  console.log("\n— Termina después: se cancela la recuperación —");
  const { data: flow } = await svc.from("flows").insert({ workspace_id: ws.id, name: "zz-test recuperacion", status: "published", nodes: [] as unknown as Json, edges: [] as unknown as Json }).select("id").single();
  const { data: session } = await svc
    .from("flow_sessions")
    .insert({ flow_id: flow!.id, channel_id: null, contact_id: after!.contact_id, status: "active", variables: {}, source_type: "form", source_id: after!.abandon_event_id })
    .select("id")
    .single();
  const { data: submission } = await svc
    .from("form_submissions")
    .insert({ workspace_id: ws.id, form_id: form!.id, form_version_id: version!.id, idempotency_key: randomUUID(), status: "received", answers: {} as Json, contact_id: after!.contact_id })
    .select("id")
    .single();
  await completePartial(svc, { formId: form!.id, sessionId: sid, submissionId: submission!.id });
  const { data: done } = await svc.from("form_partial_responses").select("status, submission_id").eq("id", row.id).single();
  check(done?.status === "completed" && done.submission_id === submission!.id, "la incompleta pasa a terminada con su respuesta");
  const { data: cancelled } = await svc.from("flow_sessions").select("status, end_reason").eq("id", session!.id).single();
  check(cancelled?.status === "cancelled" && cancelled.end_reason === "form_completed", "la recuperación que esperaba se cancela");
  const late = await savePartial(ports, { slug, ip: `198.51.100.${ip++}`, userAgent: "verify", cookieHeader: null, payload: { session_id: sid, version_id: version!.id, answers: { nombre: "Otro" } } });
  const { data: kept } = await svc.from("form_partial_responses").select("answers, status").eq("id", row.id).single();
  check(late.result === "completed" && kept?.status === "completed" && JSON.stringify(kept.answers).includes("Ana Parcial"), "un guardado tardío no pisa una visita que ya envió");

  console.log("\n— Un Member ve la incompleta de su contacto —");
  await svc.from("contacts").update({ setter_id: member.id }).eq("id", after!.contact_id!);
  const { data: asMember2 } = await member.client.from("form_partial_responses").select("id").eq("form_id", form!.id);
  check(asMember2?.length === 1, "con el contacto a su cargo, la ve");

  console.log("\n— Con el vínculo de contactos apagado —");
  await svc.from("forms").update({ contact_config: { ...contactConfig, mode: "none" } as unknown as Json }).eq("id", form!.id);
  const sid2 = randomUUID();
  await savePartial(ports, { slug, ip: `198.51.100.${ip++}`, userAgent: "verify", cookieHeader: null, payload: { session_id: sid2, version_id: version!.id, answers: { nombre: "Sin Vinculo", email: "zz-test-sinvinculo@example.test" } } });
  const { data: row2 } = await svc.from("form_partial_responses").select("id").eq("form_id", form!.id).eq("session_id", sid2).single();
  await svc.from("form_partial_responses").update({ updated_at: new Date(Date.now() - 2 * 3600_000).toISOString() }).eq("id", row2!.id);
  const noLink = await runAbandonCheck(svc, row2!.id);
  const { data: noContact } = await svc.from("contacts").select("id").eq("workspace_id", ws.id).eq("email", "zz-test-sinvinculo@example.test");
  check(noLink === "abandoned" && (noContact ?? []).length === 0, "se marca sin terminar, pero no se crea ningún contacto", noLink);

  console.log("\n— Fusión de contactos —");
  const { data: main } = await svc.from("contacts").insert({ workspace_id: ws.id, display_name: "zz-test principal", email: "zz-test-principal@example.test" }).select("id").single();
  await svc.from("contacts").update({ deleted_at: new Date().toISOString(), metadata: { merged_into: main!.id } as unknown as Json }).eq("id", after!.contact_id!);
  const { data: moved } = await svc.from("form_partial_responses").select("contact_id").eq("id", row.id).single();
  check(moved?.contact_id === main!.id, "la incompleta pasa al contacto principal");

  console.log("\n— Abandono por pregunta —");
  const sid3 = randomUUID();
  const onlySeen = await savePartial(ports, { slug, ip: `198.51.100.${ip++}`, userAgent: "verify", cookieHeader: null, payload: { session_id: sid3, version_id: version!.id, answers: {}, seen_fields: ["nombre"] } });
  const { data: seenRow } = await svc.from("form_partial_responses").select("id, answered_count, seen_fields").eq("form_id", form!.id).eq("session_id", sid3).single();
  check(onlySeen.result === "saved" && seenRow?.answered_count === 0 && seenRow.seen_fields.includes("nombre"), "una visita que solo vio la primera pregunta queda registrada");
  const { data: noJob } = await svc.from("scheduled_jobs").select("id").eq("dedupe_key", `form_partial_abandon:${seenRow!.id}`);
  check((noJob ?? []).length === 0, "y no agenda «sin terminar»");
  const from = new Date(Date.now() - 86_400_000).toISOString();
  const to = new Date(Date.now() + 86_400_000).toISOString();
  const { data: funnelOwner } = await owner.client.rpc("form_question_funnel", { p_form_id: form!.id, p_from: from, p_to: to });
  const nombre = (funnelOwner ?? []).find((r) => r.field_key === "nombre");
  check(Number(nombre?.views) === 3 && Number(nombre?.completed) === 2, "cuenta por pregunta: 3 vistas y 2 completadas de «nombre»", JSON.stringify(nombre));
  const { data: funnelMember } = await member.client.rpc("form_question_funnel", { p_form_id: form!.id, p_from: from, p_to: to });
  check(Number((funnelMember ?? []).find((r) => r.field_key === "nombre")?.views) === 3, "un Member ve los totales (como las demás métricas)");
  const outsider = await makeUser("partials-outsider");
  const { data: funnelOutsider } = await outsider.client.rpc("form_question_funnel", { p_form_id: form!.id, p_from: from, p_to: to });
  check((funnelOutsider ?? []).length === 0, "alguien de otro negocio no ve nada");

  console.log("\n— Base —");
  const checkDef = sql("select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'triggers_type_check'");
  check(String(checkDef[0]?.d ?? "").includes("form_abandoned"), "triggers.type acepta form_abandoned");
  const cron = sql("select count(*)::int as n from cron.job where command ilike '%form_partial%'");
  check(cron[0]?.n === 0, "ningún cron borra las incompletas (se guardan siempre)");
  checkProtectedFunctions(sql, check);
} catch (error) {
  fail("la verificación se cortó con una excepción", error instanceof Error ? error.stack ?? error.message : String(error));
} finally {
  if (usedLimitKeys.size > 0) await svc.from("rate_limits").delete().in("key", [...usedLimitKeys]);
  try {
    sql("delete from public.scheduled_jobs j where j.type = 'form_partial_abandon' and not exists (select 1 from public.form_partial_responses p where p.id::text = j.payload ->> 'partial_id')");
  } catch {
    // se reintenta abajo con la limpieza general
  }
  const clean = await runCleanup(svc);
  if (!clean) failures++;
  try {
    sql("delete from public.scheduled_jobs j where j.type = 'form_partial_abandon' and not exists (select 1 from public.form_partial_responses p where p.id::text = j.payload ->> 'partial_id')");
  } catch (error) {
    console.error("  no pude limpiar los chequeos de sin terminar:", error instanceof Error ? error.message : error);
    failures++;
  }
}

console.log(failures === 0 ? "\nTodo en orden." : `\n${failures} falla(s)`);
process.exitCode = failures === 0 ? 0 : 1;
