#!/usr/bin/env node
/**
 * Eventos rotatorios (00557), contra la base real.
 *
 *   node scripts/verify-round-robin.mjs
 *
 * 1. Las gemelas: forma de las reglas, conteo y a quién le toca dan en SQL lo mismo que en
 *    TypeScript, con los casos compartidos (lib/scheduling/round-robin/*.cases.json).
 * 2. Las restricciones: dueño por tipo, forma de la columna, RR001, RR007 y SU001.
 * 3. Las escrituras de la columna: set_round_robin_participant y set_round_robin_settings.
 * 4. Permisos: quién crea y edita un rotatorio con su sesión (Owner, Admin, Member, un rol con
 *    scheduling.team_events y uno sin ella), y que la clave ya no esté reservada.
 * 5. book_round_robin: 10 reservas a la vez al mismo horario con 3 libres dan exactamente 3
 *    reuniones (una por persona); 10 a horarios distintos con 2 personas en 0 dan 5 y 5; el motivo
 *    queda en la reunión.
 * 6. La huella de las funciones protegidas (create_booking no cambia).
 *
 * Crea y limpia sus datos (prefijo zz-test-). Uno por vez, con el candado /private/tmp/ssa-verify.lock.
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { runCleanup } from "./test-cleanup.mjs";
import { dbTargetArgs } from "./lib/db-target.mjs";
import { checkProtectedFunctions } from "./protected-functions.mjs";
import { twinsSql, compareTwins } from "./lib/round-robin-twins.mjs";

const env = Object.fromEntries(
  readFileSync(".env", "utf8").split("\n")
    .filter((l) => l.trim() && !l.startsWith("#") && l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const URL = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const svc = createClient(URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

let failures = 0;
const ok = (m) => console.log("  ok  ", m);
const fail = (m, extra) => { console.error("  FALLA", m, extra ? `\n        ${extra}` : ""); failures++; };
const check = (cond, m, extra) => (cond ? ok(m) : fail(m, extra));

const TRANSIENT = /failed to connect as temp role|SQLSTATE 28P01|failed SASL auth|connection reset|ECONNRESET|timeout expired|unexpected status 50[234]|upstream connect error|ETIMEDOUT|SIGTERM/i;
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function sql(query) {
  for (let attempt = 1; ; attempt++) {
    try {
      const out = execFileSync("supabase", ["db", "query", ...dbTargetArgs(), query], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024, timeout: 90_000 });
      return JSON.parse(out).rows ?? [];
    } catch (e) {
      const text = `${e.stdout ?? ""}${e.stderr ?? ""}${e.message ?? ""}`;
      if (attempt >= 5 || !TRANSIENT.test(text)) throw e;
      sleepSync(2000 * attempt);
    }
  }
}

async function makeUser(tag) {
  const email = `zz-test-rr-${tag}-${Date.now()}@example.test`;
  const password = randomUUID();
  const { data, error } = await svc.auth.admin.createUser({ app_metadata: { ssa_create_workspace: true }, email, password, email_confirm: true });
  if (error) throw new Error(`no pude crear usuario ${tag}: ${error.message}`);
  const client = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error: e } = await client.auth.signInWithPassword({ email, password });
  if (e) throw new Error(`no pude loguear ${tag}: ${e.message}`);
  return { id: data.user.id, client };
}

const settings = (participants, over = {}) => ({
  v: 1, mode: "equal", max_lead: 3, period: "month", on_reschedule: "same_host", existing_owner: "prefer", owner_role: "vendedor",
  participants: participants.map((id) => ({ user_id: id, priority: 5, active: true, max_per_day: null, max_per_week: null, start_bonus: 0, start_bonus_at: null })),
  ...over,
});

try {
  console.log("\n— 1. Las gemelas: SQL = TypeScript —");
  {
    const rows = sql(twinsSql());
    compareTwins(rows[0]?.twins ?? {}, check);
  }

  console.log("\n— Preparación —");
  const { data: ws } = await svc.from("workspaces").insert({ name: "zz-test-rr", slug: `zz-test-rr-${Date.now()}` }).select("id").single();
  const owner = await makeUser("owner");
  const admin = await makeUser("admin");
  const member = await makeUser("member");
  const conClave = await makeUser("rol-con");
  const sinClave = await makeUser("rol-sin");
  const a = await makeUser("a");
  const b = await makeUser("b");
  const c = await makeUser("c");
  const { data: rolCon } = await svc.from("workspace_roles").insert({ workspace_id: ws.id, name: "zz-test Rotatorios", permissions: { keys: ["scheduling.use", "scheduling.team_events"], scopes: {} } }).select("id").single();
  const { data: rolSin } = await svc.from("workspace_roles").insert({ workspace_id: ws.id, name: "zz-test Sin rotatorios", permissions: { keys: ["scheduling.use"], scopes: {} } }).select("id").single();
  await svc.from("workspace_members").insert([
    { workspace_id: ws.id, user_id: owner.id, role: "owner" },
    { workspace_id: ws.id, user_id: admin.id, role: "admin" },
    { workspace_id: ws.id, user_id: member.id, role: "member" },
    { workspace_id: ws.id, user_id: conClave.id, role: "member", role_id: rolCon.id },
    { workspace_id: ws.id, user_id: sinClave.id, role: "member", role_id: rolSin.id },
    { workspace_id: ws.id, user_id: a.id, role: "member" },
    { workspace_id: ws.id, user_id: b.id, role: "member" },
    { workspace_id: ws.id, user_id: c.id, role: "member" },
  ]);
  const { data: cat } = await svc.from("booking_categories").select("id").eq("workspace_id", ws.id).not("parent_id", "is", null).limit(1).single();
  const baseEvent = { workspace_id: ws.id, category_id: cat.id, duration_minutes: 30, status: "active", location_type: "manual", location_text: "Zoom" };
  ok("negocio, ocho personas, dos roles y una categoría");

  console.log("\n— 2. Restricciones —");
  {
    const { error: e1 } = await svc.from("event_types").insert({ ...baseEvent, owner_user_id: a.id, scheduling_type: "round_robin", round_robin: settings([]), title: "zz-test-x", slug: "zz-test-x1" });
    check(e1?.code === "23514", "un rotatorio con dueño se rechaza", e1?.message);
    const { error: e2 } = await svc.from("event_types").insert({ ...baseEvent, owner_user_id: null, title: "zz-test-x", slug: "zz-test-x2" });
    check(e2?.code === "23514", "un individual sin dueño se rechaza", e2?.message);
    const { error: e3 } = await svc.from("event_types").insert({ ...baseEvent, owner_user_id: null, scheduling_type: "round_robin", round_robin: { ...settings([]), mode: "rotativo" }, title: "zz-test-x", slug: "zz-test-x3" });
    check(e3?.code === "23514", "un rotatorio con reglas mal formadas se rechaza", e3?.message);
  }

  const { data: ev, error: eEv } = await svc.from("event_types").insert({ ...baseEvent, owner_user_id: null, scheduling_type: "round_robin", round_robin: settings([a.id, b.id, c.id]), title: "zz-test-rotatorio", slug: "zz-test-rotatorio" }).select("id").single();
  check(!eEv, "un rotatorio válido se crea sin dueño", eEv?.message);
  {
    const { error } = await svc.from("event_types").insert({ ...baseEvent, owner_user_id: null, scheduling_type: "round_robin", round_robin: settings([]), title: "zz-test-dup", slug: "zz-test-rotatorio" });
    check(error?.code === "23505", "dos rotatorios del mismo negocio no comparten link", error?.message);
    const { error: rr1 } = await svc.from("event_types").update({ round_robin: settings([a.id]) }).eq("id", ev.id);
    check(rr1?.code === "RR001", "la columna no se escribe directo, ni con el cliente de servicio (RR001)", rr1?.message);
    const { error: rr7 } = await svc.from("event_types").update({ scheduling_type: "individual", owner_user_id: a.id, round_robin: null }).eq("id", ev.id);
    check(rr7?.code === "RR007" || rr7?.code === "RR001", "un evento no cambia de tipo", rr7?.message);
  }

  console.log("\n— SU001: un usuario de link es uno solo —");
  {
    const username = `zz-test-rr-${Date.now()}`;
    const { error: eProf } = await svc.from("scheduling_profiles").insert({ workspace_id: ws.id, user_id: a.id, username, display_name: "zz-test A", timezone: "America/Costa_Rica" });
    check(!eProf, "perfil de agenda de una persona", eProf?.message);
    const { error: e1 } = await svc.from("workspaces").update({ scheduling_username: username }).eq("id", ws.id);
    check(e1?.code === "SU001", "el negocio no puede usar el usuario de una persona", e1?.message);
    const negocio = `${username}-negocio`;
    const { error: e2 } = await svc.from("workspaces").update({ scheduling_username: negocio }).eq("id", ws.id);
    check(!e2, "el negocio guarda su usuario", e2?.message);
    const { error: e3 } = await svc.from("scheduling_profiles").update({ username: negocio }).eq("user_id", a.id).eq("workspace_id", ws.id);
    check(e3?.code === "SU001", "una persona no puede usar el usuario del negocio", e3?.message);
    const { error: e4 } = await svc.from("workspaces").update({ scheduling_username: "Con Espacios" }).eq("id", ws.id);
    check(e4?.code === "23514", "el usuario del negocio respeta el formato", e4?.message);
  }

  console.log("\n— 3. Escrituras de la columna —");
  {
    const forastero = await makeUser("forastero");
    const add = (user, action = "add", patch = {}) => svc.rpc("set_round_robin_participant", { p_event_type_id: ev.id, p_user_id: user, p_action: action, p_patch: patch });
    const { error: e1 } = await add(forastero.id);
    check(e1?.code === "RR006", "no se suma a alguien que no es del equipo", e1?.message);
    const { error: e2 } = await add(a.id);
    check(e2?.code === "RR003", "no se suma dos veces a la misma persona", e2?.message);
    const { data: d1, error: e3 } = await add(a.id, "update", { priority: 2, max_per_day: 4 });
    const pa = d1?.participants?.find((p) => p.user_id === a.id);
    check(!e3 && pa?.priority === 2 && pa?.max_per_day === 4, "se edita la prioridad y el tope de una persona", e3?.message);
    const { data: d2 } = await add(c.id, "move", { index: 0 });
    check(d2?.participants?.[0]?.user_id === c.id, "se mueve una persona al principio de la lista");
    const { data: d3 } = await add(b.id, "pause");
    check(d3?.participants?.find((p) => p.user_id === b.id)?.active === false, "se pausa una persona");
    const { data: d4 } = await add(b.id, "resume");
    const pb = d4?.participants?.find((p) => p.user_id === b.id);
    check(pb?.active === true && typeof pb?.start_bonus_at === "string", "al reactivarla se fija su punto de partida");
    const { error: e5 } = await svc.rpc("set_round_robin_settings", { p_event_type_id: ev.id, p_settings: { mode: "priority", max_lead: 50 } });
    check(e5?.code === "RR005", "reglas inválidas no se guardan (RR005)", e5?.message);
    const { data: d6, error: e6 } = await svc.rpc("set_round_robin_settings", { p_event_type_id: ev.id, p_settings: { mode: "priority", period: "week" } });
    check(!e6 && d6?.mode === "priority" && d6?.period === "week" && d6?.participants?.length === 3, "las reglas cambian sin tocar la lista", e6?.message);
    await svc.rpc("set_round_robin_settings", { p_event_type_id: ev.id, p_settings: { mode: "equal", period: "month" } });
    await add(a.id, "update", { priority: 5, max_per_day: null });
  }

  console.log("\n— 4. Permisos —");
  {
    const nuevo = (slug) => ({ ...baseEvent, owner_user_id: null, scheduling_type: "round_robin", round_robin: settings([]), title: `zz-test-${slug}`, slug: `zz-test-${slug}` });
    for (const [who, user, allowed] of [["Owner", owner, true], ["Admin", admin, true], ["un rol con scheduling.team_events", conClave, true], ["el Member", member, false], ["un rol sin la clave", sinClave, false]]) {
      const slug = `perm-${who.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "")}`;
      const { error } = await user.client.from("event_types").insert(nuevo(slug));
      check(allowed ? !error : !!error, `${who} ${allowed ? "crea" : "no crea"} un rotatorio con su sesión`, error?.message);
    }
    const { data: visto } = await member.client.from("event_types").select("id").eq("id", ev.id);
    check((visto ?? []).length === 1, "un Member ve los rotatorios del negocio");
    const { data: upd } = await member.client.from("event_types").update({ title: "zz-test-tocado" }).eq("id", ev.id).select("id");
    check((upd ?? []).length === 0, "un Member no edita un rotatorio");
    const { data: upd2, error: eUpd2 } = await conClave.client.from("event_types").update({ title: "zz-test-rotatorio" }).eq("id", ev.id).select("id");
    check((upd2 ?? []).length === 1, "quien tiene scheduling.team_events edita un rotatorio", eUpd2?.message);
    const keys = sql("SELECT private.ungrantable_keys() AS k")[0]?.k ?? [];
    check(!keys.includes("scheduling.team_events"), "scheduling.team_events ya no está reservada");
  }

  console.log("\n— 5. book_round_robin —");
  const booking = (startAt, endAt) => ({
    workspace_id: ws.id, start_at: startAt, end_at: endAt, title: "zz-test-rotatorio", name: "zz-test Persona",
    email: `zz-test-rr-${randomUUID().slice(0, 8)}@example.test`, phone: null, timezone: "America/Costa_Rica",
    location_type: "manual", location_text: "Zoom", responses: {}, origin: "public_page", utm: {}, referrer_url: null,
    uid: `zztest${randomUUID().replace(/-/g, "").slice(0, 16)}`, category_id: cat.id, category_snapshot: {}, contact_assignment: "none",
    metadata: {},
  });
  const tz = { [a.id]: "America/Costa_Rica", [b.id]: "America/Costa_Rica", [c.id]: "America/Costa_Rica" };
  {
    const start = "2031-03-04T15:00:00.000Z";
    const end = "2031-03-04T15:30:00.000Z";
    const results = await Promise.all(Array.from({ length: 10 }, () => svc.rpc("book_round_robin", {
      p_event_type_id: ev.id, p_free: [a.id, b.id, c.id], p_reachable: [a.id, b.id, c.id], p_anchor: null, p_manual_host: null,
      p_host_timezones: tz, p_booking: booking(start, end),
    })));
    const creadas = results.filter((r) => !r.error);
    const rechazos = results.filter((r) => r.error?.code === "23P01").length;
    const otros = results.filter((r) => r.error && r.error.code !== "23P01").map((r) => `${r.error.code}: ${r.error.message}`);
    const hosts = new Set(creadas.map((r) => r.data.host_user_id));
    check(creadas.length === 3 && rechazos === 7 && hosts.size === 3, `diez a la vez con tres libres: tres reuniones, una por persona (creadas ${creadas.length}, rechazos ${rechazos})`, otros.join(" | ") || undefined);
    const { data: rows } = await svc.from("bookings").select("metadata").eq("event_type_id", ev.id).eq("start_at", start);
    check((rows ?? []).every((r) => r.metadata?.round_robin?.v === 1 && typeof r.metadata.round_robin.rule === "string"), "cada reunión guarda el motivo en metadata.round_robin");
  }
  {
    const { data: ev2 } = await svc.from("event_types").insert({ ...baseEvent, owner_user_id: null, scheduling_type: "round_robin", round_robin: settings([a.id, b.id]), title: "zz-test-parejo", slug: "zz-test-parejo" }).select("id").single();
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => {
      const start = new Date(Date.UTC(2031, 4, 5 + i, 15, 0, 0)).toISOString();
      const end = new Date(Date.UTC(2031, 4, 5 + i, 15, 30, 0)).toISOString();
      return svc.rpc("book_round_robin", {
        p_event_type_id: ev2.id, p_free: [a.id, b.id], p_reachable: [a.id, b.id], p_anchor: null, p_manual_host: null,
        p_host_timezones: tz, p_booking: booking(start, end),
      });
    }));
    const errores = results.filter((r) => r.error).map((r) => `${r.error.code}: ${r.error.message}`);
    const porA = results.filter((r) => r.data?.host_user_id === a.id).length;
    const porB = results.filter((r) => r.data?.host_user_id === b.id).length;
    check(errores.length === 0 && porA === 5 && porB === 5, `diez a la vez en horarios distintos, «Por igual»: 5 y 5 (quedaron ${porA} y ${porB})`, errores.join(" | ") || undefined);
    const state = sql(`SELECT public.round_robin_state_for('${ev2.id}') AS s`)[0]?.s ?? {};
    check(state[a.id]?.count === 5 && state[b.id]?.count === 5, "el estado del evento dice 5 y 5");

    const { data: manual, error: eManual } = await svc.rpc("book_round_robin", {
      p_event_type_id: ev2.id, p_free: [a.id, b.id], p_reachable: [a.id, b.id], p_anchor: null, p_manual_host: b.id,
      p_host_timezones: tz, p_booking: booking("2031-06-01T15:00:00.000Z", "2031-06-01T15:30:00.000Z"),
    });
    check(!eManual && manual?.host_user_id === b.id && manual?.round_robin?.how === "manual", "elegida a mano: va a esa persona y queda como «manual»", eManual?.message);
    const { error: eFuera } = await svc.rpc("book_round_robin", {
      p_event_type_id: ev2.id, p_free: [c.id], p_reachable: [c.id], p_anchor: null, p_manual_host: c.id,
      p_host_timezones: tz, p_booking: booking("2031-06-02T15:00:00.000Z", "2031-06-02T15:30:00.000Z"),
    });
    check(eFuera?.code === "RR004", "a mano no se elige a alguien que no participa", eFuera?.message);
  }

  console.log("\n— 6. create_booking no cambió —");
  // Solo la que toca este módulo: book_round_robin la llama sin modificarla. (Las demás huellas las
  // controlan sus propios verify-*.)
  checkProtectedFunctions(sql, (cond, msg, extra) => {
    if (msg.includes("create_booking")) check(cond, msg, extra);
  });
} catch (err) {
  fail(`error inesperado: ${err.message}`);
} finally {
  console.log("\n— Limpieza —");
  if (!(await runCleanup(svc))) failures++;
}
console.log(failures ? `\n${failures} FALLAS` : "\nTodo verde");
process.exitCode = failures ? 1 : 0;
