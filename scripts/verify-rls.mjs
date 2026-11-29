#!/usr/bin/env node
/**
 * Verificacion de RLS: roles, scope de leads y Vault.
 *
 * Corre contra la base real. Crea un workspace, dos usuarios (Admin y Member) y
 * un lead de prueba, prueba que cada rol ve y hace exactamente lo que le
 * corresponde, y borra todo lo que creo al terminar.
 *
 * Complementa a los tests de vitest: eso prueba logica de la app, esto prueba
 * las policies de la base, que es donde vive la restriccion de verdad.
 *
 * Volver a correrlo despues de cada migracion que toque policies O GRANTS DE
 * FUNCIONES: la pasada de hardening (00045-00047) toca grants, no policies.
 *
 *   node scripts/verify-rls.mjs
 *   node scripts/verify-rls.mjs --despues-de-00143   # read_secret solo para el servidor  @plantilla-quitar(proyecto)
 *   node scripts/verify-rls.mjs --despues-de-00313   # la media del chat con el alcance de la conversacion
 *   node scripts/verify-rls.mjs --despues-de-00314   # Conocimiento interno solo con knowledge.edit
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { runCleanup } from "./test-cleanup.mjs";
import { leadScopeHelper } from "./lead-scope-helper.mjs";

const env = Object.fromEntries(
  readFileSync(".env", "utf8").split("\n")
    .filter((l) => l.trim() && !l.startsWith("#") && l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
);
const URL = env.NEXT_PUBLIC_SUPABASE_URL, ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const svc = createClient(URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

let failures = 0;
const ok = (m) => console.log("  ok  ", m);
const fail = (m, extra) => { console.error("  FALLA", m, extra ? `\n        ${extra}` : ""); failures++; };
const check = (cond, m, extra) => (cond ? ok(m) : fail(m, extra));

async function makeUser(tag) {
  const email = `zz-test-${tag}-${Date.now()}@example.test`;
  const password = randomUUID();
  const { data, error } = await svc.auth.admin.createUser({ app_metadata: { ssa_create_workspace: true }, email, password, email_confirm: true });
  if (error) throw new Error(`no pude crear usuario ${tag}: ${error.message}`);
  const client = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error: e } = await client.auth.signInWithPassword({ email, password });
  if (e) throw new Error(`no pude loguear ${tag}: ${e.message}`);
  return { id: data.user.id, client };
}
// El alcance de leads sale del ROL, no de los interruptores del workspace. Cada caso de
// este script se arma con "prendo/apago el scope" y "los sin asignar son visibles":
// `setFlags` conserva esa forma y la traduce a roles (leadScopeHelper).
// @plantilla-desde(proyecto)
// Ademas escribe las columnas viejas, que la funcion anterior a la 00136 todavia lee: asi el
// script sirve ANTES de aplicarla (para probar que el codigo nuevo no rompe nada) y DESPUES.
const POST_00136 = process.argv.includes("--despues-de-00136");
// @plantilla-hasta(proyecto)
// `read_secret` solo la ejecuta service_role: ni el Owner lee una clave con su sesion.
// @plantilla-desde(proyecto)
// Antes de aplicar la 00143 el Admin todavia la lee: sin --despues-de-00143 se prueba eso.
const SECRETS_SERVER_ONLY = process.argv.includes("--despues-de-00143");
// @plantilla-hasta(proyecto)
// 00313: la media del chat y los adjuntos de email se leen con el alcance de la conversacion.
const POST_00313 = process.argv.includes("--despues-de-00313");
// 00314: Conocimiento interno solo con knowledge.edit; la sesion no pide lo interno.
const POST_00314 = process.argv.includes("--despues-de-00314");
// @plantilla-sin(proyecto): const SECRETS_SERVER_ONLY = true;
const leadScope = leadScopeHelper(svc);
const flagState = new Map();
async function setFlags(wsId, flags) {
  const st = { scope: true, unassigned: false, ...(flagState.get(wsId) ?? {}) };
  if ("lead_scope_enabled" in flags) st.scope = flags.lead_scope_enabled;
  if ("unassigned_leads_visible_to_members" in flags) st.unassigned = flags.unassigned_leads_visible_to_members;
  flagState.set(wsId, st);
  const res = await svc.from("workspaces").update(flags).eq("id", wsId); // @plantilla-quitar(proyecto)
  await leadScope.apply(wsId, st.scope ? (st.unassigned ? "own_unassigned" : "own") : "all");
  return res; // @plantilla-quitar(proyecto)
}

try {
  const { data: ws } = await svc.from("workspaces")
    .insert({ name: "zz-test-roles", slug: `zz-test-roles-${Date.now()}` }).select("id").single();

  const admin = await makeUser("admin");
  const member = await makeUser("member");
  await svc.from("workspace_members").insert([
    { workspace_id: ws.id, user_id: admin.id, role: "admin" },
    { workspace_id: ws.id, user_id: member.id, role: "member" },
  ]);
  const { data: ch } = await svc.from("channels").insert({
    workspace_id: ws.id, platform: "instagram", late_account_id: `zz-test-${Date.now()}`,
    username: "zztest", display_name: "zz test", is_active: true,
  }).select("id").single();
  const { data: contact } = await svc.from("contacts")
    .insert({ workspace_id: ws.id, display_name: "Lead de prueba" }).select("id").single();
  const { data: conv } = await svc.from("conversations").insert({
    workspace_id: ws.id, channel_id: ch.id, contact_id: contact.id, platform: "instagram",
  }).select("id").single();

  // devuelve {seen, error} para no confundir "no lo ve" con "exploto"
  const sees = async (c, table, id) => {
    const r = await c.client.from(table).select("id").eq("id", id);
    return { seen: (r.data ?? []).length > 0, error: r.error?.message };
  };
  const seesContact = (c) => sees(c, "contacts", contact.id);
  const seesConv = (c) => sees(c, "conversations", conv.id);

  console.log("\n— Constraint de roles —");
  check(!!(await svc.from("workspace_members").update({ role: "superadmin" })
    .eq("workspace_id", ws.id).eq("user_id", member.id)).error,
    "la base rechaza un rol que no sea owner/admin/member");
  check(!!(await svc.from("workspace_invites").insert({
    workspace_id: ws.id, email: "x@example.test", role: "owner", invited_by: admin.id })).error,
    "no se puede invitar a alguien como owner");

  console.log("\n— El alcance viene acotado de fabrica —");
  // El Member de sistema vive en el codigo con alcance `own`: un workspace
  // nuevo no necesita ningun ajuste para que un Member vea solo lo suyo.
  check(!(await seesContact(member)).seen,
    "un Member nuevo NO ve un lead sin asignar (alcance own por defecto)");

  console.log("\n— Alcance `all` en el rol: vuelve a verse todo —");
  await setFlags(ws.id, { lead_scope_enabled: false });
  for (const [who, c] of [["Admin", admin], ["Member", member]]) {
    const r = await seesContact(c);
    check(r.seen, `el ${who} ve el contacto`, r.error);
  }
  { const r = await seesConv(member); check(r.seen, "el Member ve la conversacion", r.error); }

  console.log("\n— Alcance `own`, lead sin asignar —");
  await setFlags(ws.id, { lead_scope_enabled: true, unassigned_leads_visible_to_members: false });
  { const r = await seesContact(admin); check(r.seen, "el Admin sigue viendo todo", r.error); }
  check(!(await seesContact(member)).seen, "el Member NO ve un contacto que no tiene asignado");
  check(!(await seesConv(member)).seen, "el Member NO ve la conversacion");
  { const { data: m } = await member.client.from("messages").select("id").eq("conversation_id", conv.id);
    check((m ?? []).length === 0, "los mensajes de esa conversacion tampoco le llegan"); }

  console.log("\n— Alcance `own_unassigned` (los suyos + los sin asignar) —");
  await setFlags(ws.id, { unassigned_leads_visible_to_members: true });
  { const r = await seesContact(member); check(r.seen, "con ese alcance, el Member ve los leads sin asignar", r.error); }
  {
    // Los sin asignar NO son los de otra persona: un lead que tiene setter, aunque
    // no sea el Member, sigue fuera.
    const { data: ajeno } = await svc.from("contacts")
      .insert({ workspace_id: ws.id, display_name: "zz-test lead de otro", setter_id: admin.id }).select("id").single();
    check(!(await sees(member, "contacts", ajeno.id)).seen,
      "pero NO ve un lead que tiene a otra persona asignada");
    await svc.from("contacts").delete().eq("id", ajeno.id);
  }
  // @plantilla-desde(proyecto)
  if (POST_00136) {
    // Despues de la 00136 los interruptores viejos no cuentan: manda el rol.
    await setFlags(ws.id, { lead_scope_enabled: true, unassigned_leads_visible_to_members: false });
    await svc.from("workspaces").update({ unassigned_leads_visible_to_members: true }).eq("id", ws.id);
    check(!(await seesContact(member)).seen,
      "con alcance own, prender 'sin asignar visibles' en el workspace ya NO le abre nada");
    await svc.from("workspaces").update({ lead_scope_enabled: false }).eq("id", ws.id);
    check(!(await seesContact(member)).seen,
      "ni apagar el alcance de leads del workspace: manda el rol");
    await svc.from("workspaces").update({ lead_scope_enabled: true, unassigned_leads_visible_to_members: false }).eq("id", ws.id);
    await setFlags(ws.id, { unassigned_leads_visible_to_members: true });
  }
  // @plantilla-hasta(proyecto)

  console.log("\n— Scope PRENDIDO, lead asignado al Member —");
  await setFlags(ws.id, { unassigned_leads_visible_to_members: false });
  await svc.from("conversations").update({ assigned_to: member.id }).eq("id", conv.id);
  { const r = await seesContact(member); check(r.seen, "el Member ve el contacto donde esta asignado", r.error); }
  { const r = await seesConv(member); check(r.seen, "y ve su conversacion", r.error); }
  // El caso positivo de los mensajes. Va pegado al negativo de mas arriba a
  // proposito: desde la Fase 3 la policy de messages exige ADEMAS ser miembro
  // del workspace (columna workspace_id, migracion 00054), y una condicion de
  // mas puede negar acceso legitimo tan facil como una de menos. Sin esta
  // linea, un workspace_id mal completado se veria como "todo verde".
  {
    await svc.from("messages").insert({
      conversation_id: conv.id, direction: "inbound",
      text: "zz-test-scope", platform_message_id: `zz-scope-${Date.now()}`, status: "delivered",
    });
    const { data: m } = await member.client.from("messages").select("id").eq("conversation_id", conv.id);
    check((m ?? []).length > 0, "y SI ve los mensajes de su propia conversacion");
  }

  // Bloque 4 (migracion 00028): ver la conversacion y ver al lead pasaron a ser
  // lo mismo. Lo primero que hay que fijar es que la unificacion no ESCONDA
  // nada: quien es el agente asignado tiene que seguir viendo su conversacion
  // aunque no figure como setter ni como vendedor del contacto.
  console.log("\n— El agente asignado ve su conversacion aunque no sea setter ni vendedor —");
  {
    await svc.from("contacts")
      .update({ setter_id: null, vendedor_id: null }).eq("id", contact.id);
    await svc.from("conversations").update({ assigned_to: member.id }).eq("id", conv.id);

    for (const visibles of [false, true]) {
      await setFlags(ws.id, { unassigned_leads_visible_to_members: visibles });
      const etiqueta = visibles ? "con los sin asignar visibles" : "con los sin asignar ocultos";

      const c = await seesConv(member);
      check(c.seen, `${etiqueta}, el agente asignado ve su conversacion`, c.error);
      const l = await seesContact(member);
      check(l.seen, `${etiqueta}, y ve al contacto detras de esa conversacion`, l.error);
    }
    await setFlags(ws.id, { unassigned_leads_visible_to_members: false });
  }

  // Si esta segunda conversacion se viera sin que se viera el contacto, en la
  // bandeja apareceria sin nombre.
  console.log("\n— Dos conversaciones del mismo lead, una asignada a otro —");
  {
    await svc.from("contacts")
      .update({ setter_id: null, vendedor_id: null }).eq("id", contact.id);
    await svc.from("conversations").update({ assigned_to: admin.id }).eq("id", conv.id);

    const { data: ch2 } = await svc.from("channels").insert({
      workspace_id: ws.id, platform: "whatsapp", late_account_id: `zz-test-wa-${Date.now()}`,
      display_name: "zz test wa", is_active: true,
    }).select("id").single();
    const { data: conv2 } = await svc.from("conversations").insert({
      workspace_id: ws.id, channel_id: ch2.id, contact_id: contact.id, platform: "whatsapp",
    }).select("id").single();

    const veConv2 = async () => {
      const r = await member.client.from("conversations").select("id").eq("id", conv2.id);
      return { seen: (r.data ?? []).length > 0, error: r.error?.message };
    };

    await setFlags(ws.id, { unassigned_leads_visible_to_members: true });
    check(!(await veConv2()).seen,
      "el Member no ve la conversacion sin asignar de un lead que no puede ver");
    check(!(await seesContact(member)).seen, "ni al contacto, que es lo coherente");

    // Y al reves: si el lead pasa a ser suyo, ve las dos conversaciones,
    // incluida la que tiene otro agente. Ese es el cambio de la 00028.
    await svc.from("contacts").update({ vendedor_id: member.id }).eq("id", contact.id);
    { const r = await veConv2();
      check(r.seen, "como vendedor del lead, ve su conversacion sin asignar", r.error); }
    { const r = await seesConv(member);
      check(r.seen, "y tambien la que tiene otro agente asignado", r.error); }

    await svc.from("conversations").delete().eq("id", conv2.id);
    await svc.from("channels").delete().eq("id", ch2.id);
    await svc.from("contacts").update({ vendedor_id: null }).eq("id", contact.id);
    await setFlags(ws.id, { unassigned_leads_visible_to_members: false });
  }

  console.log("\n— Sin ninguna relacion con el lead no se ve nada —");
  {
    await svc.from("contacts")
      .update({ setter_id: admin.id, vendedor_id: admin.id }).eq("id", contact.id);
    await svc.from("conversations").update({ assigned_to: admin.id }).eq("id", conv.id);
    check(!(await seesConv(member)).seen, "el Member no ve la conversacion de un lead ajeno");
    check(!(await seesContact(member)).seen, "ni al lead");
    { const r = await seesConv(admin); check(r.seen, "el Admin sigue viendo todo", r.error); }
  }

  console.log("\n— Scope PRENDIDO, lead asignado a otro —");
  await svc.from("conversations").update({ assigned_to: admin.id }).eq("id", conv.id);
  check(!(await seesContact(member)).seen, "el Member NO ve el lead de otro");

  // Bloque 3: setter_id y vendedor_id son la otra mitad del scope. Con la
  // conversacion asignada al Admin, lo unico que puede devolverle el lead al
  // Member es figurar como setter o como vendedor.
  console.log("\n— Scope PRENDIDO, el Member es setter —");
  await svc.from("contacts").update({ setter_id: member.id }).eq("id", contact.id);
  { const r = await seesContact(member); check(r.seen, "el Member ve el lead donde es setter", r.error); }
  { const r = await seesConv(member);
    check(r.seen, "y ve su conversacion aunque el agente asignado sea otro", r.error); }

  console.log("\n— Scope PRENDIDO, el Member es vendedor —");
  await svc.from("contacts").update({ setter_id: null, vendedor_id: member.id }).eq("id", contact.id);
  { const r = await seesContact(member); check(r.seen, "el Member ve el lead donde es vendedor", r.error); }
  { const r = await seesConv(member); check(r.seen, "y ve su conversacion", r.error); }

  console.log("\n— Scope PRENDIDO, setter y vendedor de otro —");
  await svc.from("contacts").update({ setter_id: admin.id, vendedor_id: admin.id }).eq("id", contact.id);
  check(!(await seesContact(member)).seen, "el Member NO ve el lead con setter y vendedor de otro");
  check(!(await seesConv(member)).seen, "ni su conversacion");

  // Un lead con setter o vendedor NO es un lead "sin asignar", aunque ninguna
  // conversacion tenga agente: si no, prender el flag de los sin asignar
  // abriria leads que ya tienen dueño.
  console.log("\n— Un lead con setter no cuenta como sin asignar —");
  await setFlags(ws.id, { unassigned_leads_visible_to_members: true });
  await svc.from("conversations").update({ assigned_to: null }).eq("id", conv.id);
  check(!(await seesContact(member)).seen,
    "con los sin asignar visibles, el Member sigue sin ver un lead que tiene setter");
  await setFlags(ws.id, { unassigned_leads_visible_to_members: false });

  console.log("\n— Escritura: el scope tambien corta el UPDATE —");
  await member.client.from("contacts").update({ display_name: "editado por quien no debe" })
    .eq("id", contact.id);
  { const { data } = await svc.from("contacts").select("display_name").eq("id", contact.id).single();
    check(data.display_name === "Lead de prueba",
      "el Member no puede editar un lead que no le corresponde"); }

  console.log("\n— Notas del contacto —");
  await svc.from("contacts").update({ setter_id: member.id, vendedor_id: null }).eq("id", contact.id);
  { const { data: nota, error } = await member.client.from("contact_notes").insert({
      contact_id: contact.id, workspace_id: ws.id, content: "nota del member", created_by: member.id,
    }).select("id").single();
    check(!error && !!nota, "el Member puede anotar en su lead", error?.message);

    const { data: ajena } = await svc.from("contact_notes").insert({
      contact_id: contact.id, workspace_id: ws.id, content: "nota del admin", created_by: admin.id,
    }).select("id").single();

    await member.client.from("contact_notes").update({ content: "pisada" }).eq("id", ajena.id);
    { const { data } = await svc.from("contact_notes").select("content").eq("id", ajena.id).single();
      check(data.content === "nota del admin", "un Member no puede editar la nota de otro"); }

    { const { error: e } = await admin.client.from("contact_notes")
        .update({ content: "corregida por admin" }).eq("id", nota.id);
      const { data } = await svc.from("contact_notes").select("content").eq("id", nota.id).single();
      check(data.content === "corregida por admin", "un Admin si puede editar la nota de otro", e?.message); }

    await svc.from("contact_notes").update({ deleted_at: new Date().toISOString() }).eq("id", nota.id);
    { const { data } = await member.client.from("contact_notes").select("id").eq("id", nota.id);
      check((data ?? []).length === 0, "una nota borrada no aparece"); }

    // Con el lead fuera del scope, sus notas tampoco se ven: la policy consulta
    // contacts, asi que hereda el scope sola.
    await svc.from("contacts").update({ setter_id: admin.id }).eq("id", contact.id);
    { const { data } = await member.client.from("contact_notes").select("id").eq("contact_id", contact.id);
      check((data ?? []).length === 0, "las notas de un lead ajeno tampoco se ven"); }
    await svc.from("contacts").update({ setter_id: member.id }).eq("id", contact.id); }

  console.log("\n— Audit log por rol —");
  { await svc.from("audit_log").insert([
      { workspace_id: ws.id, entity_type: "contact", entity_id: contact.id, action: "update", performed_by: member.id },
      { workspace_id: ws.id, entity_type: "contact", entity_id: contact.id, action: "update", performed_by: admin.id },
    ]);
    const { data: verMember } = await member.client.from("audit_log").select("performed_by").eq("workspace_id", ws.id);
    check((verMember ?? []).every((r) => r.performed_by === member.id),
      "un Member solo ve sus propias acciones en el audit log");
    const { data: verAdmin } = await admin.client.from("audit_log").select("id").eq("workspace_id", ws.id);
    check((verAdmin ?? []).length >= 2, "un Admin ve las acciones de todos");
    const { error: e } = await member.client.from("audit_log").insert({
      workspace_id: ws.id, entity_type: "contact", entity_id: contact.id, action: "delete", performed_by: admin.id });
    check(!!e, "nadie puede escribir una entrada de audit log a nombre de otro"); }

  console.log("\n— Borrado logico —");
  { await svc.from("contacts").update({ deleted_at: new Date().toISOString() }).eq("id", contact.id);
    check(!(await seesContact(admin)).seen, "un contacto borrado no lo ve ni el Admin");
    await svc.from("conversations").update({ deleted_at: new Date().toISOString() }).eq("id", conv.id);
    check(!(await seesConv(admin)).seen, "una conversacion borrada tampoco");
    await svc.from("contacts").update({ deleted_at: null }).eq("id", contact.id);
    await svc.from("conversations").update({ deleted_at: null }).eq("id", conv.id);
    { const r = await seesContact(admin); check(r.seen, "y al restaurarlo vuelve a aparecer", r.error); } }

  await svc.from("contacts").update({ setter_id: null, vendedor_id: null }).eq("id", contact.id);
  await setFlags(ws.id, { lead_scope_enabled: false });

  console.log("\n— Configuracion fuera del alcance del Member —");
  await member.client.from("workspaces").update({ name: "hackeado" }).eq("id", ws.id);
  { const { data } = await svc.from("workspaces").select("name").eq("id", ws.id).single();
    check(data.name === "zz-test-roles", "el Member no puede editar el workspace (ni apagar el scope)"); }
  check(!!(await member.client.from("channels").insert({
    workspace_id: ws.id, platform: "whatsapp", late_account_id: "zz-hack" })).error,
    "el Member no puede conectar canales");
  check(!!(await member.client.from("workspace_invites").insert({
    workspace_id: ws.id, email: "z@example.test", role: "member", invited_by: member.id })).error,
    "el Member no puede invitar");

  console.log("\n— Lo que si puede el Admin —");
  { const { data, error } = await admin.client.from("workspace_invites").insert({
      workspace_id: ws.id, email: `zz-inv-${Date.now()}@example.test`, role: "member", invited_by: admin.id,
    }).select("id, expires_at, created_at").single();
    check(!error && !!data, "el Admin puede invitar", error?.message);
    if (data) {
      const dias = Math.round((new Date(data.expires_at) - new Date(data.created_at)) / 86400000);
      check(dias === 7, `la invitacion expira a los 7 dias (dio ${dias})`);
    } }
  { const { error } = await admin.client.from("workspace_members").update({ role: "admin" })
      .eq("workspace_id", ws.id).eq("user_id", member.id);
    const { data } = await svc.from("workspace_members").select("role")
      .eq("workspace_id", ws.id).eq("user_id", member.id).single();
    check(data.role === "admin", "el Admin puede cambiar el rol de un miembro", error?.message);
    await svc.from("workspace_members").update({ role: "member" })
      .eq("workspace_id", ws.id).eq("user_id", member.id); }
  { await admin.client.from("workspace_members").update({ role: "owner" })
      .eq("workspace_id", ws.id).eq("user_id", member.id);
    const { data } = await svc.from("workspace_members").select("role")
      .eq("workspace_id", ws.id).eq("user_id", member.id).single();
    check(data.role !== "owner", "un Admin no puede promover a nadie a Owner"); }
  { const { data } = await admin.client.from("workspace_members").select("user_id").eq("workspace_id", ws.id);
    check((data ?? []).length === 2, "el Admin puede listar los miembros del workspace"); }

  console.log("\n— Vault por rol —");
  { const { error } = await admin.client.rpc("store_secret",
      { secret_name: "zz_test", secret_value: "abc123", workspace_id: ws.id });
    check(!error, "el Admin puede guardar un secret", error?.message);
    const { data: leido } = await svc.rpc("read_secret", { secret_name: "zz_test", workspace_id: ws.id });
    check(leido === "abc123", "el servidor (service role) lo lee");
    if (SECRETS_SERVER_ONLY) {
      const { data, error } = await admin.client.rpc("read_secret", { secret_name: "zz_test", workspace_id: ws.id });
      check(!!error && /permission denied/.test(error.message) && data == null,
        "el Admin NO puede leerlo con su sesion", error?.message ?? "lo leyo");
      // El permiso es de la funcion, no del rol: se prueba igual con un Owner.
      await svc.from("workspace_members").update({ role: "owner" }).eq("workspace_id", ws.id).eq("user_id", admin.id);
      const { data: dOwner, error: eOwner } = await admin.client.rpc("read_secret", { secret_name: "zz_test", workspace_id: ws.id });
      await svc.from("workspace_members").update({ role: "admin" }).eq("workspace_id", ws.id).eq("user_id", admin.id);
      check(!!eOwner && /permission denied/.test(eOwner.message) && dOwner == null,
        "ni el Owner", eOwner?.message ?? "lo leyo");
      // @plantilla-desde(proyecto)
    } else {
      const { data } = await admin.client.rpc("read_secret", { secret_name: "zz_test", workspace_id: ws.id });
      check(data === "abc123", "el Admin todavia lo lee con su sesion (antes de la 00143)");
      // @plantilla-hasta(proyecto)
    }
    const { error: e1 } = await member.client.rpc("read_secret", { secret_name: "zz_test", workspace_id: ws.id });
    check(!!e1 && /forbidden|permission denied/.test(e1.message), "el Member no puede leer secrets");
    const { error: e2 } = await member.client.rpc("store_secret",
      { secret_name: "zz_test2", secret_value: "x", workspace_id: ws.id });
    check(!!e2 && /forbidden/.test(e2.message), "ni guardarlos");
    await svc.rpc("delete_secret", { secret_name: "zz_test", workspace_id: ws.id }); }


  console.log("\n— RPC heredadas: la anon key no puede escribir —");
  { // increment_unread es SECURITY DEFINER y no valida nada. Estuvo abierta a
    // anon (la key publica del frontend) hasta la migracion 00045: cualquiera
    // podia reabrir conversaciones ajenas y escribir en el preview que se ve en
    // la bandeja.
    const anon = createClient(URL, ANON, { auth: { persistSession: false } });

    const { data: antes } = await svc.from("conversations")
      .select("last_message_preview, status").eq("id", conv.id).single();

    const { error } = await anon.rpc("increment_unread",
      { conv_id: conv.id, preview: "zz-defaceado" });
    check(!!error, "anon no puede llamar increment_unread", "no dio error");

    // Chequear solo el error no alcanza: podria venir de otro lado con la
    // escritura ya hecha.
    const { data: despues } = await svc.from("conversations")
      .select("last_message_preview, status").eq("id", conv.id).single();
    check(despues.last_message_preview === antes.last_message_preview,
      "y el preview de la conversacion quedo intacto",
      `quedo: ${despues.last_message_preview}`);

    const { error: e2 } = await anon.rpc("increment_broadcast_sent",
      { b_id: "00000000-0000-0000-0000-000000000000" });
    check(!!e2, "anon tampoco puede tocar los contadores de broadcast");

    const { error: e3 } = await member.client.rpc("increment_unread",
      { conv_id: conv.id, preview: "zz" });
    check(!!e3, "un usuario logueado tampoco: es una primitiva del sistema");

    const { error: e4 } = await anon.rpc("is_workspace_member", { ws_id: ws.id });
    check(!!e4, "anon no puede llamar is_workspace_member"); }

  console.log("\n— Canario: la app sigue leyendo —");
  { // is_workspace_member la llaman ~37 policies, y una expresion de policy se
    // evalua con el rol de la sesion. Si alguien le revoca EXECUTE a
    // `authenticated` para callar al linter, TODA lectura de la app se cae con
    // "permission denied for function". Este caso es lo que lo detecta.
    const { error } = await admin.client.from("contacts").select("id").limit(1);
    check(!error, "un usuario logueado sigue pudiendo leer contactos",
      error?.message);
    const { error: e2 } = await admin.client.from("conversations").select("id").limit(1);
    check(!e2, "y conversaciones", e2?.message); }

  console.log("\n— scheduled_jobs es solo del service role —");
  { const { data: job } = await svc.from("scheduled_jobs").insert({
      type: "zz_test_job",
      payload: { zz: "dato sensible de prueba" },
      run_at: new Date(Date.now() + 3600_000).toISOString(),
    }).select("id").single();

    // El payload de los jobs reales lleva el texto del mensaje del lead.
    const { data: vistosMember } = await member.client.from("scheduled_jobs").select("id");
    check((vistosMember ?? []).length === 0,
      "un Member no ve ningun job", `vio ${(vistosMember ?? []).length}`);

    // Que un Admin tampoco lea es intencional: es una cola interna. Si alguien
    // "arregla" esto agregando una policy, este caso lo frena.
    const { data: vistosAdmin } = await admin.client.from("scheduled_jobs").select("id");
    check((vistosAdmin ?? []).length === 0,
      "un Admin tampoco: la cola no es una pantalla", `vio ${(vistosAdmin ?? []).length}`);

    const { data: insertado } = await member.client.from("scheduled_jobs")
      .insert({ type: "zz_intruso", payload: {}, run_at: new Date().toISOString() })
      .select("id");
    check((insertado ?? []).length === 0, "un Member no puede encolar trabajo");

    // El UPDATE abierto permitia colgar todos los flows con una espera.
    await member.client.from("scheduled_jobs").update({ status: "completed" }).eq("id", job.id);
    const { data: sigue } = await svc.from("scheduled_jobs")
      .select("status").eq("id", job.id).single();
    check(sigue.status === "pending",
      "ni marcar como completados los jobs pendientes", `quedo en ${sigue.status}`);

    await svc.from("scheduled_jobs").delete().eq("id", job.id); }


  console.log("\n— find_or_link_contact es solo del service role —");
  { const args = {
      p_channel_id: ch.id,
      p_sender_id: `zz-intruso-${Date.now()}`,
      p_display_name: "zz intruso",
      p_username: null, p_avatar_url: null, p_phone: null, p_email: null,
      p_interaction_at: new Date().toISOString(),
      p_stamp_existing: false,
    };

    const { error: eMember } = await member.client.rpc("find_or_link_contact", args);
    check(!!eMember, "un Member no puede crear contactos por RPC directo");

    // Que un Admin tampoco pueda es a proposito: el acceso admin se ejerce por
    // las rutas, que validan el rol y despues usan service client.
    const { error: eAdmin } = await admin.client.rpc("find_or_link_contact", args);
    check(!!eAdmin, "un Admin tampoco: pasa por las rutas, no por la RPC");

    // Y que el service SI pueda, para que un revoke de mas no deje el backfill
    // del Inbox fallando en silencio.
    const { data: creado, error: eSvc } = await svc.rpc("find_or_link_contact", args);
    check(!eSvc && !!creado?.contact_id,
      "el service role si puede: el backfill del Inbox sigue andando", eSvc?.message);
    if (creado?.contact_id) await svc.from("contacts").delete().eq("id", creado.contact_id); }

  console.log("\n— Base de conocimiento (00049) —");
  { const { data: doc } = await svc.from("knowledge_base").insert({
      workspace_id: ws.id, title: "zz-test documento", status: "ready",
      content_md: "El plan avanzado cuesta 1200 dolares.", chunk_count: 1,
    }).select("id").single();

    // Un embedding cualquiera de la dimension correcta.
    const embedding = `[${Array.from({ length: 1024 }, (_, i) => (i === 0 ? 1 : 0)).join(",")}]`;
    const { error: eChunk } = await svc.from("knowledge_chunks").insert({
      workspace_id: ws.id, document_id: doc.id, chunk_index: 0,
      content: "El plan avanzado cuesta 1200 dolares.", embedding,
    });
    check(!eChunk, "el service role puede indexar fragmentos", eChunk?.message);

    // La KB es conocimiento del negocio, no de un lead: todo el equipo la lee. Desde la 00314 la lee quien
    // tiene knowledge.view, knowledge.edit o agents.view; aca el Member tiene un rol de prueba sin ninguna
    // clave (lead-scope-helper), asi que esto solo vale antes. Lo nuevo lo prueba el bloque "(00314)".
    if (!POST_00314) check((await sees(member, "knowledge_base", doc.id)).seen,
      "un Member LEE la base de conocimiento");
    check((await sees(admin, "knowledge_base", doc.id)).seen,
      "un Admin LEE la base de conocimiento");

    // Pero solo Owner/Admin la gestionan.
    const { error: eIns } = await member.client.from("knowledge_base")
      .insert({ workspace_id: ws.id, title: "zz-test intruso", status: "ready" });
    check(!!eIns, "un Member NO puede crear documentos");

    const { data: upd } = await member.client.from("knowledge_base")
      .update({ title: "pisado por un member" }).eq("id", doc.id).select("id");
    check(!upd || upd.length === 0, "un Member NO puede editar documentos");

    const { data: del } = await member.client.from("knowledge_base")
      .delete().eq("id", doc.id).select("id");
    check(!del || del.length === 0, "un Member NO puede borrar documentos");

    // Los fragmentos no los escribe nadie a mano, ni un Admin.
    const { error: eChunkAdmin } = await admin.client.from("knowledge_chunks").insert({
      workspace_id: ws.id, document_id: doc.id, chunk_index: 99,
      content: "inyectado", embedding,
    });
    check(!!eChunkAdmin, "ni un Admin puede escribir un fragmento a mano");

    // La busqueda semantica exige pertenecer al workspace.
    const { error: eBusca } = await member.client.rpc("match_knowledge_chunks", {
      p_workspace_id: ws.id, p_query_embedding: embedding, p_match_count: 5, p_min_similarity: 0,
    });
    check(!eBusca, "un miembro del workspace puede buscar en la KB", eBusca?.message);

    const { error: eAjeno } = await member.client.rpc("match_knowledge_chunks", {
      p_workspace_id: randomUUID(), p_query_embedding: embedding, p_match_count: 5, p_min_similarity: 0,
    });
    check(!!eAjeno, "buscar en la KB de OTRO workspace se rechaza");

    // Cascade: borrar el documento se lleva los fragmentos.
    await svc.from("knowledge_base").delete().eq("id", doc.id);
    const { data: huerfanos } = await svc.from("knowledge_chunks")
      .select("id").eq("document_id", doc.id);
    check((huerfanos ?? []).length === 0, "borrar el documento se lleva sus fragmentos"); }

  console.log("\n— Notificaciones y scope (00051) —");
  { // Una del workspace, sin destinatario: es para los admins.
    const { data: nAdmin } = await svc.from("notifications").insert({
      workspace_id: ws.id, type: "channel_disconnected",
      title: "zz-test canal caido", entity_type: "channel", entity_id: ch.id,
    }).select("id").single();

    check((await sees(admin, "notifications", nAdmin.id)).seen,
      "un Admin VE las notificaciones del workspace");
    check(!(await sees(member, "notifications", nAdmin.id)).seen,
      "un Member NO ve un aviso de administracion (canal caido)");

    // Una dirigida al Member: la ve aunque no sea de un lead suyo.
    const { data: nSuya } = await svc.from("notifications").insert({
      workspace_id: ws.id, type: "human_takeover", title: "zz-test para el member",
      recipient_id: member.id,
    }).select("id").single();
    check((await sees(member, "notifications", nSuya.id)).seen,
      "un Member VE las dirigidas a el");

    // Y el scope de leads: una que apunta a una conversacion que NO le toca.
    await setFlags(ws.id, { lead_scope_enabled: true, unassigned_leads_visible_to_members: false });
    await svc.from("conversations").update({ assigned_to: admin.id }).eq("id", conv.id);

    const { data: nAjena } = await svc.from("notifications").insert({
      workspace_id: ws.id, type: "human_takeover", title: "zz-test lead ajeno",
      entity_type: "conversation", entity_id: conv.id,
    }).select("id").single();
    check(!(await sees(member, "notifications", nAjena.id)).seen,
      "un Member NO ve el aviso de un lead que no le corresponde");

    // La misma notificacion, con la conversacion asignada a el: ahora si.
    await svc.from("conversations").update({ assigned_to: member.id }).eq("id", conv.id);
    check((await sees(member, "notifications", nAjena.id)).seen,
      "y SI la ve cuando la conversacion pasa a ser suya");

    // Marcar leido es lo unico que se puede hacer.
    const { data: leida } = await admin.client.from("notifications")
      .update({ read_at: new Date().toISOString() }).eq("id", nAdmin.id).select("id");
    check((leida ?? []).length === 1, "un Admin puede marcar leido");

    // Nadie inserta a mano: si pudiera, le fabricaria un aviso a otro.
    const { error: eFalso } = await admin.client.from("notifications").insert({
      workspace_id: ws.id, type: "human_takeover", title: "zz-test fabricado",
    });
    check(!!eFalso, "ni un Admin puede crear notificaciones a mano");

    await setFlags(ws.id, { lead_scope_enabled: false });
    await svc.from("notifications").delete().eq("workspace_id", ws.id); }

  console.log("\n— Agente de IA: config, runs y costos (00058-00060) —");
  { // Scope prendido y la conversacion de prueba asignada al Admin: para el
    // Member es un lead ajeno.
    await setFlags(ws.id, { lead_scope_enabled: true, unassigned_leads_visible_to_members: false });
    await svc.from("conversations").update({ assigned_to: admin.id }).eq("id", conv.id);

    // Config del agente
    const { data: ag, error: eAg } = await admin.client.from("agents")
      .insert({ workspace_id: ws.id, name: "zz-test agente" }).select("id").single();
    check(!eAg && !!ag, "un Admin puede crear un agente", eAg?.message);
    const { error: eAgMember } = await member.client.from("agents")
      .insert({ workspace_id: ws.id, name: "zz-test agente del member" });
    check(!!eAgMember, "un Member NO puede crear un agente");

    if (ag) {
      const { data: agVisto } = await member.client.from("agents")
        .select("id, is_enabled, enabled_channel_ids").eq("id", ag.id);
      check((agVisto ?? []).length === 1,
        "un Member VE el estado del agente (lo necesita para el toggle de la bandeja)");
      const { error: eTopes } = await member.client.from("agents")
        .select("daily_cost_limit_usd").eq("id", ag.id);
      check(!!eTopes, "un Member NO puede leer los topes de gasto del agente");
      const { error: eTopesAdmin } = await admin.client.from("agents")
        .select("monthly_cost_limit_usd").eq("id", ag.id);
      check(!!eTopesAdmin,
        "ni un Admin lee los topes con el cliente de usuario (se leen con service role)");
      const { data: upd } = await member.client.from("agents")
        .update({ is_enabled: true }).eq("id", ag.id).select("id");
      check((upd ?? []).length === 0, "un Member NO puede encender el agente");

      // Versiones del prompt: inmutables
      const { data: v1, error: eV1 } = await admin.client.from("agent_prompt_versions")
        .insert({ workspace_id: ws.id, agent_id: ag.id, version: 1, system_prompt: "zz", created_by: admin.id })
        .select("id").single();
      check(!eV1 && !!v1, "un Admin guarda una version del prompt", eV1?.message);
      const { error: eFirma } = await admin.client.from("agent_prompt_versions")
        .insert({ workspace_id: ws.id, agent_id: ag.id, version: 2, system_prompt: "zz", created_by: member.id });
      check(!!eFirma, "no se puede guardar una version firmada por otro usuario");
      if (v1) {
        const { data: editada } = await admin.client.from("agent_prompt_versions")
          .update({ system_prompt: "reescrito" }).eq("id", v1.id).select("id");
        check((editada ?? []).length === 0, "una version del prompt NO se puede editar (inmutable)");
      }
      check(!(await sees(member, "agent_prompt_versions", v1?.id ?? randomUUID())).seen,
        "un Member NO ve el historial del prompt");

      // Runs
      const runBase = { workspace_id: ws.id, source: "agent", agent_id: ag.id, trigger: "inbound_message",
        status: "responded", provider: "anthropic", model: "claude-sonnet-5",
        input_tokens: 1000, output_tokens: 200, cost_usd: 0.004 };
      const { data: runAjeno } = await svc.from("agent_runs")
        .insert({ ...runBase, conversation_id: conv.id, contact_id: contact.id, channel_id: ch.id })
        .select("id").single();
      const { data: runSinConv } = await svc.from("agent_runs")
        .insert({ workspace_id: ws.id, source: "kb_indexing", trigger: "job", status: "completed", cost_usd: 0.0001 })
        .select("id").single();
      await svc.from("agent_run_steps").insert({
        workspace_id: ws.id, run_id: runAjeno.id, step_index: 0, kind: "model_call",
        input: { texto: "zz-test contenido del lead" },
      });

      check((await sees(admin, "agent_runs", runAjeno.id)).seen, "un Admin VE los runs del workspace");
      check(!(await sees(member, "agent_runs", runAjeno.id)).seen,
        "un Member NO ve el run de un lead ajeno");
      const { data: pasoAjeno } = await member.client.from("agent_run_steps")
        .select("id").eq("run_id", runAjeno.id);
      check((pasoAjeno ?? []).length === 0, "un Member NO ve los pasos (texto del lead) de un run ajeno");
      check(!(await sees(member, "agent_runs", runSinConv.id)).seen,
        "un Member NO ve runs sin conversacion (indexacion, costos del sistema)");

      // La conversacion pasa a ser suya: ve el run, pero nunca el costo.
      await svc.from("conversations").update({ assigned_to: member.id }).eq("id", conv.id);
      check((await sees(member, "agent_runs", runAjeno.id)).seen,
        "un Member VE el run cuando la conversacion es suya");
      const { data: pasoSuyo } = await member.client.from("agent_run_steps")
        .select("id").eq("run_id", runAjeno.id);
      check((pasoSuyo ?? []).length === 1, "y sus pasos");
      for (const col of ["cost_usd", "input_tokens", "pricing_id"]) {
        const { error: eCol } = await member.client.from("agent_runs").select(col).eq("id", runAjeno.id);
        check(!!eCol, `un Member NO puede leer agent_runs.${col}`);
      }
      const { error: eStar } = await member.client.from("agent_runs").select("*").eq("id", runAjeno.id);
      check(!!eStar, "select('*') sobre agent_runs se rechaza (el REVOKE esta aplicado de verdad)");
      const { error: eStarAdmin } = await admin.client.from("agent_runs").select("cost_usd").eq("id", runAjeno.id);
      check(!!eStarAdmin, "ni un Admin lee costos con el cliente de usuario (solo servidor)");

      // Gasto por dia y dispersion (00112): solo service role, como ai_cost_report.
      // Un run sin precio (cost_usd NULL con tokens) cuenta en runs y en
      // missing_pricing, y suma 0 al costo.
      await svc.from("agent_runs")
        .insert({ workspace_id: ws.id, source: "kb_indexing", trigger: "job", status: "completed", embedding_tokens: 500 });
      const rango = {
        p_workspace_id: ws.id,
        p_from: new Date(Date.now() - 86_400_000).toISOString(),
        p_to: new Date(Date.now() + 60_000).toISOString(),
      };
      for (const [quien, cliente] of [["un Member", member.client], ["un Admin", admin.client]]) {
        const { error: eDia } = await cliente.rpc("ai_spend_by_day", { ...rango, p_tz: "America/Costa_Rica" });
        check(!!eDia, `${quien} NO puede llamar ai_spend_by_day con su cliente (solo servidor)`);
        const { error: eDisp } = await cliente.rpc("ai_runs_scatter", rango);
        check(!!eDisp, `${quien} NO puede llamar ai_runs_scatter con su cliente (solo servidor)`);
      }
      const { data: serie, error: eSerie } = await svc.rpc("ai_spend_by_day", { ...rango, p_tz: "America/Costa_Rica" });
      const sumar = (k) => (serie ?? []).reduce((acc, e) => acc + Number(e[k]), 0);
      check(!eSerie && sumar("runs") === 3 && Math.abs(sumar("cost_usd") - 0.0041) < 1e-9 && sumar("missing_pricing") === 1,
        "ai_spend_by_day cuenta los tres runs, suma su costo y marca el que no tiene precio",
        eSerie?.message ?? JSON.stringify(serie));
      check(new Set((serie ?? []).map((e) => e.day)).size === 2 && (serie ?? []).length === 4,
        "ai_spend_by_day devuelve el dia sin runs en cero, para cada origen del rango", JSON.stringify(serie));
      const { data: puntos, error: ePuntos } = await svc.rpc("ai_runs_scatter", rango);
      check(!ePuntos && (puntos ?? []).length === 3 && (puntos ?? []).some((p) => p.cost_usd === null),
        "ai_runs_scatter devuelve las filas, con el costo NULL tal cual (sin precio no es $0)",
        ePuntos?.message ?? JSON.stringify(puntos));

      // Escritura: solo service role
      const { error: eRunIns } = await admin.client.from("agent_runs")
        .insert({ workspace_id: ws.id, source: "agent", trigger: "manual", status: "responded" });
      check(!!eRunIns, "ni un Admin puede crear un run a mano");
      const { data: runUpd } = await admin.client.from("agent_runs")
        .update({ status: "error" }).eq("id", runAjeno.id).select("id");
      check((runUpd ?? []).length === 0, "ni un Admin puede modificar un run");
      const { error: eStepIns } = await admin.client.from("agent_run_steps")
        .insert({ workspace_id: ws.id, run_id: runAjeno.id, step_index: 9, kind: "tool_call" });
      check(!!eStepIns, "ni un Admin puede crear un paso a mano");
    }

    // Precios: Owner/Admin leen, solo Owner escribe
    const { data: precio } = await svc.from("model_pricing").insert({
      workspace_id: ws.id, provider: "zz", model: "zz-test-model",
      input_per_mtok: 1, output_per_mtok: 2, cached_input_per_mtok: 0.1,
    }).select("id").single();
    check((await sees(admin, "model_pricing", precio.id)).seen, "un Admin VE la tabla de precios");
    check(!(await sees(member, "model_pricing", precio.id)).seen, "un Member NO ve la tabla de precios");
    const { data: precioAdmin } = await admin.client.from("model_pricing")
      .update({ input_per_mtok: 0 }).eq("id", precio.id).select("id");
    check((precioAdmin ?? []).length === 0, "un Admin NO puede cambiar precios (solo Owner)");

    // Busqueda filtrada: rechaza otro workspace, igual que la original
    const vec = `[${Array.from({ length: 1024 }, () => 0.001).join(",")}]`;
    const { error: eFiltAjeno } = await member.client.rpc("match_knowledge_chunks_filtered", {
      p_workspace_id: randomUUID(), p_query_embedding: vec, p_match_count: 3,
      p_min_similarity: 0, p_tags: null, p_include_internal: false,
    });
    check(!!eFiltAjeno, "la busqueda filtrada contra OTRO workspace se rechaza");

    // El filtro de acceso del agente, ADENTRO del SQL (00062). Tres documentos
    // con el MISMO embedding (misma similitud): la unica diferencia entre ellos
    // es el tag y el flag internal_only, asi que lo que filtra es la consulta.
    const docBase = { workspace_id: ws.id, status: "ready", chunk_count: 1 };
    const { data: kbDocs } = await svc.from("knowledge_base").insert([
      { ...docBase, title: "zz-test publico ventas", tags: ["ventas"], internal_only: false },
      { ...docBase, title: "zz-test interno ventas", tags: ["ventas"], internal_only: true },
      { ...docBase, title: "zz-test otro tag", tags: ["equipo"], internal_only: false },
    ]).select("id, title");
    const byTitle = Object.fromEntries((kbDocs ?? []).map((d) => [d.title, d.id]));
    await svc.from("knowledge_chunks").insert((kbDocs ?? []).map((d) => ({
      workspace_id: ws.id, document_id: d.id, chunk_index: 0, content: d.title, embedding: vec,
    })));
    const buscar = (tags) => svc.rpc("match_knowledge_chunks_filtered", {
      p_workspace_id: ws.id, p_query_embedding: vec, p_match_count: 10,
      p_min_similarity: 0, p_tags: tags, p_include_internal: false,
    });
    const { data: todos, error: eTodos } = await buscar(null);
    const idsTodos = (todos ?? []).map((r) => r.document_id);
    check(!eTodos && !idsTodos.includes(byTitle["zz-test interno ventas"]),
      "un documento internal_only NO sale de la busqueda del agente", eTodos?.message);
    check(idsTodos.includes(byTitle["zz-test publico ventas"]) && idsTodos.includes(byTitle["zz-test otro tag"]),
      "sin tags configurados, trae toda la base salvo lo interno");
    const { data: ventas } = await buscar(["ventas"]);
    const idsVentas = (ventas ?? []).map((r) => r.document_id);
    check(idsVentas.length === 1 && idsVentas[0] === byTitle["zz-test publico ventas"],
      "con tags configurados, solo trae documentos de esos tags (y nunca el interno)");
    const { data: original } = await svc.rpc("match_knowledge_chunks", {
      p_workspace_id: ws.id, p_query_embedding: vec, p_match_count: 10, p_min_similarity: 0,
    });
    check((original ?? []).length === 3, "la busqueda original (00049) sigue intacta para los scripts de siempre");
    if (POST_00314) {
      // El Member de sistema (agents.view, sin knowledge.view) ve lo no interno y nunca lo interno.
      await setFlags(ws.id, { lead_scope_enabled: true, unassigned_leads_visible_to_members: false });
      const interno = byTitle["zz-test interno ventas"];
      const { data: vistos } = await member.client.from("knowledge_base").select("id").eq("workspace_id", ws.id);
      const idsVistos = (vistos ?? []).map((d) => d.id);
      check(idsVistos.includes(byTitle["zz-test publico ventas"]) && !idsVistos.includes(interno),
        "(00314) un Member ve lo no interno y NO lo interno");
      const { data: frag } = await member.client.from("knowledge_chunks").select("document_id").eq("workspace_id", ws.id);
      check(!(frag ?? []).some((f) => f.document_id === interno), "(00314) un Member NO lee los fragmentos de lo interno");
      const { data: vistosAdmin } = await admin.client.from("knowledge_base").select("id").eq("workspace_id", ws.id);
      check((vistosAdmin ?? []).length === 3, "(00314) un Admin ve todo, tambien lo interno");
      const { error: eInterno } = await member.client.rpc("match_knowledge_chunks_filtered", {
        p_workspace_id: ws.id, p_query_embedding: vec, p_match_count: 10,
        p_min_similarity: 0, p_tags: null, p_include_internal: true,
      });
      check(!!eInterno, "(00314) con la sesion no se puede pedir lo interno");
      const { data: origMember, error: eOrig } = await member.client.rpc("match_knowledge_chunks", {
        p_workspace_id: ws.id, p_query_embedding: vec, p_match_count: 10, p_min_similarity: 0,
      });
      check(!eOrig && !(origMember ?? []).some((r) => r.document_id === interno),
        "(00314) la busqueda original con la sesion no devuelve lo interno", eOrig?.message);
    }
    await svc.from("knowledge_base").delete().eq("workspace_id", ws.id);

    // La cola de jobs sigue siendo solo del service role
    const { error: ePush } = await admin.client.rpc("push_debounced_job", {
      p_type: "agent_burst", p_dedupe_key: "zz-test", p_payload: {}, p_run_at: new Date().toISOString(), p_deadline: null,
    });
    check(!!ePush, "ni un Admin puede agendar un turno del agente a mano");

    await setFlags(ws.id, { lead_scope_enabled: false }); }

  console.log("\n— Acciones del agente en el audit log y reversion (00068) —");
  { await setFlags(ws.id, { lead_scope_enabled: true, unassigned_leads_visible_to_members: false });
    const { data: agRow } = await svc.from("agents").insert({ workspace_id: ws.id, name: "zz-test agente acciones" }).select("id").single();
    const { data: leadAjeno } = await svc.from("contacts")
      .insert({ workspace_id: ws.id, display_name: "zz-test lead ajeno", setter_id: admin.id }).select("id").single();
    await svc.from("contacts").update({ setter_id: member.id }).eq("id", contact.id);
    const { data: acciones } = await svc.from("audit_log").insert([
      { workspace_id: ws.id, entity_type: "contact", entity_id: contact.id, action: "temperature",
        changes: { lead_temperature: { old: null, new: "hot" } }, performed_by_agent_id: agRow.id },
      { workspace_id: ws.id, entity_type: "contact", entity_id: leadAjeno.id, action: "temperature",
        changes: { lead_temperature: { old: null, new: "hot" } }, performed_by_agent_id: agRow.id },
      { workspace_id: ws.id, entity_type: "conversation", entity_id: conv.id, action: "human_takeover",
        changes: { agent_enabled: { old: null, new: false } }, performed_by_agent_id: agRow.id },
    ]).select("id, entity_id");
    const propia = acciones.find((a) => a.entity_id === contact.id);
    const ajena = acciones.find((a) => a.entity_id === leadAjeno.id);
    const deConv = acciones.find((a) => a.entity_id === conv.id);
    check((await sees(member, "audit_log", propia.id)).seen, "un Member VE la accion del agente sobre su lead (performed_by NULL, via scope)");
    check(!(await sees(member, "audit_log", ajena.id)).seen, "un Member NO ve la accion del agente sobre un lead ajeno");
    check((await sees(member, "audit_log", deConv.id)).seen, "un Member VE la accion del agente sobre su conversacion");
    check((await sees(admin, "audit_log", ajena.id)).seen, "un Admin ve todas las acciones del agente");
    const { data: marcada } = await member.client.from("audit_log")
      .update({ reverted_at: new Date().toISOString() }).eq("id", propia.id).select("id");
    check((marcada ?? []).length === 0, "un Member NO puede marcar una accion como revertida (solo service role)");
    const { data: marcadaAdmin } = await admin.client.from("audit_log")
      .update({ reverted_at: new Date().toISOString() }).eq("id", propia.id).select("id");
    check((marcadaAdmin ?? []).length === 0, "ni un Admin: la marca la pone el servidor");
    const { data: rev, error: eRev } = await member.client.from("audit_log").insert({
      workspace_id: ws.id, entity_type: "contact", entity_id: contact.id, action: "revert",
      changes: { lead_temperature: { old: "hot", new: null } }, metadata: { reverted_audit_id: propia.id }, performed_by: member.id,
    }).select("id").single();
    check(!eRev && !!rev, "un Member puede dejar su entrada revert firmada por el", eRev?.message);
    const { error: eCols } = await member.client.from("agents").select("close_after_inactive_hours, burst_max_age_hours").eq("id", agRow.id);
    check(!eCols, "las columnas nuevas de agents (00066/00067) son legibles por el cliente", eCols?.message);
    await svc.from("contacts").update({ setter_id: null }).eq("id", contact.id);
    await setFlags(ws.id, { lead_scope_enabled: false }); }

  console.log("\n— Borradores del agente (00070/00071, Bloque 2c) —");
  { await setFlags(ws.id, { lead_scope_enabled: true, unassigned_leads_visible_to_members: false });
    const { data: agRow } = await svc.from("agents").insert({ workspace_id: ws.id, name: "zz-test agente borradores" }).select("id").single();
    await svc.from("contacts").update({ setter_id: member.id }).eq("id", contact.id);
    const { data: ajenoC } = await svc.from("contacts")
      .insert({ workspace_id: ws.id, display_name: "zz-test lead ajeno 2c", setter_id: admin.id }).select("id").single();
    const { data: ajenoConv } = await svc.from("conversations").insert({
      workspace_id: ws.id, channel_id: ch.id, contact_id: ajenoC.id, platform: "instagram",
    }).select("id").single();
    const base = { workspace_id: ws.id, agent_id: agRow.id, channel_id: ch.id, body: "Hola, te cuento", burst_last_inbound_at: new Date().toISOString() };
    const { data: propio, error: eIns } = await svc.from("agent_drafts")
      .insert({ ...base, conversation_id: conv.id, contact_id: contact.id }).select("id").single();
    check(!eIns && !!propio, "el service role deja un borrador", eIns?.message);
    const { data: ajeno } = await svc.from("agent_drafts")
      .insert({ ...base, conversation_id: ajenoConv.id, contact_id: ajenoC.id }).select("id").single();

    check((await sees(member, "agent_drafts", propio.id)).seen, "un Member VE el borrador de su lead");
    check(!(await sees(member, "agent_drafts", ajeno.id)).seen, "un Member NO ve el borrador de un lead ajeno");
    check((await sees(admin, "agent_drafts", ajeno.id)).seen, "un Admin ve todos los borradores");

    const { error: eMemberIns } = await member.client.from("agent_drafts")
      .insert({ ...base, conversation_id: conv.id, contact_id: contact.id, status: "discarded" });
    check(!!eMemberIns, "un Member NO puede crear un borrador (INSERT solo service role)");
    const { error: eBody } = await member.client.from("agent_drafts").update({ body: "otra cosa" }).eq("id", propio.id);
    check(!!eBody, "un Member NO puede cambiar el texto propuesto (sin GRANT sobre body)");
    const { data: comoOtro } = await member.client.from("agent_drafts")
      .update({ status: "discarded", decided_by: admin.id }).eq("id", propio.id).select("id");
    check((comoOtro ?? []).length === 0, "un Member NO puede decidir a nombre de otra persona (WITH CHECK decided_by)");
    const { data: marcaSent } = await member.client.from("agent_drafts")
      .update({ status: "sent", decided_by: member.id, sent_body: "x" }).eq("id", propio.id).select("id");
    check((marcaSent ?? []).length === 0, "un Member NO puede marcar 'sent' (lo marca el servidor despues de enviar)");
    const { data: ajenoTomado } = await member.client.from("agent_drafts")
      .update({ status: "sending", decided_by: member.id, decided_at: new Date().toISOString() }).eq("id", ajeno.id).select("id");
    check((ajenoTomado ?? []).length === 0, "un Member NO puede tomar el borrador de un lead ajeno");
    const { data: tomado, error: eTomar } = await member.client.from("agent_drafts")
      .update({ status: "sending", decided_by: member.id, decided_at: new Date().toISOString(), sent_body: "Hola, te cuento" })
      .eq("id", propio.id).in("status", ["pending", "failed"]).select("id");
    check(!eTomar && (tomado ?? []).length === 1, "un Member SI toma (aprueba) el borrador de su lead", eTomar?.message);
    const { data: otraVez } = await member.client.from("agent_drafts")
      .update({ status: "sending", decided_by: member.id }).eq("id", propio.id).in("status", ["pending", "failed"]).select("id");
    check((otraVez ?? []).length === 0, "bloqueo optimista: tomarlo dos veces no afecta filas");

    const { error: eDos } = await svc.from("agent_drafts").insert({ ...base, conversation_id: conv.id, contact_id: contact.id });
    check(eDos?.code === "23505", "dos borradores vivos en la misma conversacion son imposibles (indice unico, con uno en sending)", eDos?.message);
    await svc.from("agent_drafts").update({ status: "failed", send_error: "zz" }).eq("id", propio.id);
    const { error: eFailed } = await svc.from("agent_drafts").insert({ ...base, conversation_id: conv.id, contact_id: contact.id });
    check(eFailed?.code === "23505", "failed tambien es vivo: no puede convivir con un pending", eFailed?.message);
    await svc.from("agent_drafts").update({ status: "sent", sent_body: "Hola, te cuento" }).eq("id", propio.id);
    const { data: resucitado } = await member.client.from("agent_drafts")
      .update({ status: "discarded", decided_by: member.id }).eq("id", propio.id).select("id");
    check((resucitado ?? []).length === 0, "un borrador terminado no se toca desde el navegador");

    // El panel del contacto (§8): un Member edita el estado de SUS leads y no el de los ajenos.
    const { data: tempPropia, error: eTemp } = await member.client.from("contacts")
      .update({ lead_temperature: "hot", next_followup_date: new Date().toISOString(), notes: "zz nota" }).eq("id", contact.id).select("id");
    check(!eTemp && (tempPropia ?? []).length === 1, "un Member edita temperatura, seguimiento y notas de su lead", eTemp?.message);
    const { data: tempAjena } = await member.client.from("contacts").update({ lead_temperature: "cold" }).eq("id", ajenoC.id).select("id");
    check((tempAjena ?? []).length === 0, "un Member NO edita el estado de un lead ajeno");

    const { error: eModes } = await member.client.from("agents").select("channel_modes").eq("id", agRow.id);
    check(!eModes, "agents.channel_modes es legible por el cliente (GRANT de la 00070)", eModes?.message);
    const { error: eRunCols } = await member.client.from("agent_runs").select("inbound_at, responded_at").limit(1);
    check(!eRunCols, "agent_runs.inbound_at y responded_at son legibles por el cliente", eRunCols?.message);

    // Metricas que se defienden solas (00071)
    await svc.from("agent_drafts").insert({
      ...base, conversation_id: ajenoConv.id, contact_id: ajenoC.id, status: "discarded",
      decided_by: admin.id, decided_at: new Date().toISOString(), discard_reason: "no aplica",
    });
    const desde = new Date(Date.now() - 3_600_000).toISOString(), hasta = new Date(Date.now() + 60_000).toISOString();
    const { data: mMember, error: eMm } = await member.client.rpc("draft_queue_metrics", {
      p_workspace_id: ws.id, p_from: desde, p_to: hasta, p_user_id: admin.id,
    });
    check(!eMm && mMember?.scope === "person" && mMember?.discarded === 0,
      "un Member que pide los numeros de otra persona recibe los suyos (la base lo fuerza)", eMm?.message ?? JSON.stringify(mMember));
    const { data: mAdmin, error: eMa } = await admin.client.rpc("draft_queue_metrics", {
      p_workspace_id: ws.id, p_from: desde, p_to: hasta, p_user_id: admin.id,
    });
    check(!eMa && mAdmin?.discarded === 1, "un Admin si puede pedir los numeros de una persona", eMa?.message ?? JSON.stringify(mAdmin));
    const { error: ePersonM } = await member.client.rpc("draft_queue_metrics_by_person", { p_workspace_id: ws.id, p_from: desde, p_to: hasta });
    check(!!ePersonM, "el desglose por persona rebota para un Member");
    const { error: ePersonA } = await admin.client.rpc("draft_queue_metrics_by_person", { p_workspace_id: ws.id, p_from: desde, p_to: hasta });
    check(!ePersonA, "y funciona para un Admin", ePersonA?.message);

    // push_debounced_job: la instruccion de regenerar es volatil en los dos sentidos
    const pushJob = (key, payload, volatile) => svc.rpc("push_debounced_job", {
      p_type: "zz_test_job", p_dedupe_key: key, p_payload: payload,
      p_run_at: new Date(Date.now() + 3_600_000).toISOString(), p_deadline: null,
      ...(volatile ? { p_volatile_keys: volatile } : {}),
    });
    const payloadOf = async (key) => (await svc.from("scheduled_jobs").select("payload").eq("dedupe_key", key).eq("status", "pending").single()).data?.payload;
    const k1 = `zz-test-volatile-a-${Date.now()}`, k2 = `zz-test-volatile-b-${Date.now()}`;
    await pushJob(k1, { regenerate_of: "d-1", regenerate_instruction: "mas corto", last_message_at: "a" });
    await pushJob(k1, { last_message_at: "b" }, ["regenerate_instruction"]);
    const p1 = await payloadOf(k1);
    check(p1 && !("regenerate_instruction" in p1) && p1.regenerate_of === "d-1",
      "mensaje nuevo sobre una regeneracion en espera: se descarta la instruccion y se conserva la cadena", JSON.stringify(p1));
    await pushJob(k2, { last_message_at: "a" });
    await pushJob(k2, { regenerate_of: "d-2", regenerate_instruction: "no el precio", last_message_at: "b" }, ["regenerate_instruction"]);
    const p2 = await payloadOf(k2);
    check(p2 && !("regenerate_instruction" in p2), "regeneracion sobre un mensaje en espera: la instruccion tampoco entra", JSON.stringify(p2));
    const { error: eOld } = await svc.rpc("push_debounced_job", {
      p_type: "zz_test_job", p_dedupe_key: `zz-test-firma-vieja-${Date.now()}`, p_payload: {}, p_run_at: new Date(Date.now() + 3_600_000).toISOString(), p_deadline: null,
    });
    check(!eOld, "la firma vieja de cinco parametros sigue funcionando", eOld?.message);
    await svc.from("scheduled_jobs").delete().eq("type", "zz_test_job");

    await svc.from("contacts").update({ setter_id: null }).eq("id", contact.id);
    await setFlags(ws.id, { lead_scope_enabled: false }); }

  console.log("\n— Etiquetas con efecto sobre el agente (00073) —");
  { await setFlags(ws.id, { lead_scope_enabled: true, unassigned_leads_visible_to_members: false });
    await svc.from("contacts").update({ setter_id: member.id, vendedor_id: null }).eq("id", contact.id);
    await svc.from("conversations").update({ agent_enabled: null, assigned_to: null }).eq("id", conv.id);
    const convState = async (id = conv.id) =>
      (await svc.from("conversations").select("agent_enabled, agent_disabled_by_tag_id").eq("id", id).single()).data;

    // Quien puede crear y tocar etiquetas con efecto.
    const { data: comun, error: eComun } = await member.client.from("tags")
      .insert({ workspace_id: ws.id, name: "zz-comun" }).select("id").single();
    check(!eComun && !!comun, "un Member crea una etiqueta comun", eComun?.message);
    const { error: eEfecto } = await member.client.from("tags")
      .insert({ workspace_id: ws.id, name: "zz-efecto-member", disables_agent: true });
    check(!!eEfecto, "un Member NO crea una etiqueta con efecto");
    const { data: updComun } = await member.client.from("tags").update({ disables_agent: true }).eq("id", comun.id).select("id");
    check((updComun ?? []).length === 0, "un Member NO le pone efecto a una etiqueta comun");
    const { data: known, error: eKnown } = await admin.client.from("tags")
      .insert({ workspace_id: ws.id, name: "zz-es-conocido", disables_agent: true, assigns_to: admin.id }).select("id").single();
    check(!eKnown && !!known, "un Admin crea una etiqueta con efecto", eKnown?.message);
    const { data: renom } = await member.client.from("tags").update({ name: "zz-otro" }).eq("id", known.id).select("id");
    check((renom ?? []).length === 0, "un Member no renombra una etiqueta con efecto");
    const { data: borrada } = await member.client.from("tags").delete().eq("id", known.id).select("id");
    check((borrada ?? []).length === 0, "ni la borra");

    // Ponerla: apaga y asigna. La pone el Member sobre un lead suyo.
    const { error: eApply } = await member.client.from("contact_tags").insert({ contact_id: contact.id, tag_id: known.id });
    check(!eApply, "un Member puede aplicarle la etiqueta a un lead suyo", eApply?.message);
    let st = await convState();
    check(st.agent_enabled === false && st.agent_disabled_by_tag_id === known.id, "etiquetar apaga el agente y deja la marca", JSON.stringify(st));
    { const { data } = await svc.from("contacts").select("setter_id, vendedor_id").eq("id", contact.id).single();
      check(data.setter_id === admin.id && data.vendedor_id === admin.id, "y asigna setter y vendedor a la persona de la etiqueta", JSON.stringify(data)); }
    { const { data } = await svc.from("audit_log").select("performed_by, metadata")
        .eq("entity_id", contact.id).eq("action", "tag_effect").order("performed_at", { ascending: false }).limit(1).single();
      const forced = data?.metadata?.conversations_forced_off;
      check(data?.performed_by === member.id && Array.isArray(forced) && forced[0]?.id === conv.id && "previous" in forced[0],
        "el audit dice quien la puso y el estado previo de cada conversacion", JSON.stringify(data)); }

    // El caso pedido: etiquetar -> contestar a mano -> sacar -> vuelve a heredar.
    // La respuesta a mano se simula como applyManualReply con una marca de
    // error vieja: reescribe agent_enabled = false aunque ya estaba en false.
    await svc.from("conversations").update({ last_agent_error_at: new Date().toISOString() }).eq("id", conv.id);
    await svc.from("conversations").update({ agent_enabled: false, last_agent_error_at: null, last_agent_error_run_id: null }).eq("id", conv.id);
    st = await convState();
    check(st.agent_disabled_by_tag_id === known.id, "contestar a mano una conversacion ya apagada por la etiqueta no borra la marca", JSON.stringify(st));
    await admin.client.from("contact_tags").delete().eq("contact_id", contact.id).eq("tag_id", known.id);
    st = await convState();
    check(st.agent_enabled === null && st.agent_disabled_by_tag_id === null,
      "etiquetar, contestar a mano y sacar la etiqueta: la conversacion vuelve a heredar", JSON.stringify(st));
    { const { data } = await svc.from("contacts").select("setter_id").eq("id", contact.id).single();
      check(data.setter_id === admin.id, "sacar la etiqueta no toca la asignacion"); }

    // Prender y volver a apagar a mano: sacar la etiqueta no la toca.
    await admin.client.from("contact_tags").insert({ contact_id: contact.id, tag_id: known.id });
    await admin.client.from("conversations").update({ agent_enabled: true }).eq("id", conv.id);
    st = await convState();
    check(st.agent_enabled === true && st.agent_disabled_by_tag_id === null, "prender a mano gana sobre la etiqueta y limpia la marca", JSON.stringify(st));
    await admin.client.from("conversations").update({ agent_enabled: false }).eq("id", conv.id);
    await admin.client.from("contact_tags").delete().eq("contact_id", contact.id).eq("tag_id", known.id);
    st = await convState();
    check(st.agent_enabled === false, "apagada a mano despues: sacar la etiqueta la deja apagada", JSON.stringify(st));

    // Conversaciones nuevas nacen apagadas; borrar la etiqueta revierte.
    await svc.from("conversations").update({ agent_enabled: null }).eq("id", conv.id);
    await admin.client.from("contact_tags").insert({ contact_id: contact.id, tag_id: known.id });
    const { data: ch2 } = await svc.from("channels").insert({
      workspace_id: ws.id, platform: "whatsapp", late_account_id: `zz-test-wa-${Date.now()}`, is_active: true,
    }).select("id").single();
    const { data: conv2 } = await svc.from("conversations").insert({
      workspace_id: ws.id, channel_id: ch2.id, contact_id: contact.id, platform: "whatsapp",
    }).select("id, agent_enabled, agent_disabled_by_tag_id").single();
    check(conv2?.agent_enabled === false && conv2?.agent_disabled_by_tag_id === known.id,
      "una conversacion nueva de un contacto etiquetado nace con el agente apagado", JSON.stringify(conv2));
    const { error: eDel } = await admin.client.from("tags").delete().eq("id", known.id);
    check(!eDel, "un Admin puede borrar la etiqueta con efecto", eDel?.message);
    const [s1, s2] = [await convState(), await convState(conv2.id)];
    check(s1.agent_enabled === null && s2.agent_enabled === null, "borrar la etiqueta de la tabla libera todas sus conversaciones", JSON.stringify([s1, s2]));

    // La accion masiva va con el cliente del usuario: la RLS decide.
    const { data: ajeno, error: eAjeno } = await member.client.from("contact_tags")
      .insert({ contact_id: contact.id, tag_id: comun.id }).select("contact_id");
    check(!!eAjeno || (ajeno ?? []).length === 0, "un Member no etiqueta un lead que ya no es suyo");

    await svc.from("conversations").update({ agent_enabled: null }).eq("id", conv.id);
    await svc.from("contacts").update({ setter_id: null, vendedor_id: null }).eq("id", contact.id);
    await setFlags(ws.id, { lead_scope_enabled: false }); }

  console.log("\n— Etapa 2: conexiones y cuentas sociales (00082) —");
  { // Un segundo workspace, con su propio Owner, para probar que nadie cruza.
    const otro = await makeUser("otro");
    const { data: wsOtro } = await svc.from("workspaces")
      .insert({ name: "zz-test-otro-ws", slug: `zz-test-otro-${Date.now()}` }).select("id").single();
    await svc.from("workspace_members").insert({ workspace_id: wsOtro.id, user_id: otro.id, role: "owner" });

    const { data: conn } = await svc.from("oauth_connections").insert({
      workspace_id: ws.id, provider: "google", vault_secret_prefix: "oauth_google_zz",
      account_label: "Canal de prueba", granted_scopes: ["youtube.upload"],
    }).select("id").single();
    const { data: cuenta } = await svc.from("social_accounts").insert({
      workspace_id: ws.id, platform: "youtube", username: "zz-test-yt", display_name: "Canal de prueba",
      publishers: [{ publisher: "postproxy", status: "available", account_ref: null, status_reason: null, verified_at: null, manually_enabled: false }],
    }).select("id").single();

    // Lectura: el Admin del workspace si, el Member no, el de afuera tampoco.
    check((await sees(admin, "oauth_connections", conn.id)).seen,
      "un Admin ve las conexiones OAuth de su workspace");
    check(!(await sees(member, "oauth_connections", conn.id)).seen,
      "un Member NO ve las conexiones OAuth (dicen con que cuenta y que permisos)");
    check(!(await sees(otro, "oauth_connections", conn.id)).seen,
      "el Owner de OTRO workspace no ve estas conexiones");

    check((await sees(member, "social_accounts", cuenta.id)).seen,
      "un Member SI ve las cuentas sociales: el editor de contenido las necesita");
    check(!(await sees(otro, "social_accounts", cuenta.id)).seen,
      "el Owner de OTRO workspace no ve estas cuentas");

    // Escritura cruzada: ni con el id correcto.
    { const { error } = await otro.client.from("social_accounts")
        .update({ display_name: "secuestrado" }).eq("id", cuenta.id);
      const { data: after } = await svc.from("social_accounts").select("display_name").eq("id", cuenta.id).single();
      check(after.display_name === "Canal de prueba",
        "otro workspace no puede editar una cuenta social ajena", error?.message); }

    { const { error } = await otro.client.from("social_accounts").insert({
        workspace_id: ws.id, platform: "tiktok", username: "colado",
      }).select("id");
      const { data: rows } = await svc.from("social_accounts").select("id").eq("workspace_id", ws.id).eq("platform", "tiktok");
      check((rows ?? []).length === 0,
        "otro workspace no puede crear una cuenta social dentro del nuestro", error?.message); }

    // Un Member no escribe cuentas sociales ni siquiera en su propio workspace.
    { const { error } = await member.client.from("social_accounts")
        .update({ display_name: "cambiado por el member" }).eq("id", cuenta.id);
      const { data: after } = await svc.from("social_accounts").select("display_name").eq("id", cuenta.id).single();
      check(after.display_name === "Canal de prueba",
        "un Member no edita por donde publica el negocio", error?.message); }

    // Nadie escribe oauth_connections con el cliente de un usuario: solo el
    // servidor, que ya verifico el rol antes de empezar el flujo.
    { const { error } = await admin.client.from("oauth_connections")
        .update({ account_label: "cambiado" }).eq("id", conn.id);
      const { data: after } = await svc.from("oauth_connections").select("account_label").eq("id", conn.id).single();
      check(after.account_label === "Canal de prueba",
        "ni un Admin escribe oauth_connections directo: eso es del servidor", error?.message); }

    // Los unicos: una cuenta por red y una conexion por proveedor.
    { const { error } = await svc.from("social_accounts")
        .insert({ workspace_id: ws.id, platform: "youtube", username: "otra" });
      check(!!error, "no se pueden tener dos cuentas de la misma red en un workspace"); }
    // Desde la 00374 Google admite varios canales de YouTube por negocio (uno por fila, el id del canal en
    // external_account_id), pero no el MISMO canal dos veces. El resto de los proveedores, una conexion por negocio.
    { const extra = [];
      const ins = (row) => svc.from("oauth_connections")
        .insert({ workspace_id: ws.id, vault_secret_prefix: `oauth_zz_${randomUUID().slice(0, 8)}`, ...row }).select("id").maybeSingle();
      const a = await ins({ provider: "google", external_account_id: "UCzz-test-canal-1" });
      if (a.data) extra.push(a.data.id);
      check(!a.error, "se puede conectar un canal de YouTube mas en el mismo workspace", a.error?.message);
      const b = await ins({ provider: "google", external_account_id: "UCzz-test-canal-1" });
      if (b.data) extra.push(b.data.id);
      check(!!b.error, "no se puede conectar dos veces el mismo canal de YouTube en un workspace");
      const c = await ins({ provider: "linkedin" });
      if (c.data) extra.push(c.data.id);
      check(!c.error, "se puede conectar LinkedIn", c.error?.message);
      const d = await ins({ provider: "linkedin" });
      if (d.data) extra.push(d.data.id);
      check(!!d.error, "no se pueden tener dos conexiones de LinkedIn en un workspace");
      if (extra.length) {
        const { error } = await svc.from("oauth_connections").delete().in("id", extra);
        check(!error, "limpieza de las conexiones de prueba", error?.message);
      } }
    { const { error } = await svc.from("oauth_connections")
        .insert({ workspace_id: wsOtro.id, provider: "google", vault_secret_prefix: "oauth_google_otro" });
      check(!error, "pero otro workspace si puede conectar el mismo proveedor", error?.message); }

    // La base rechaza un publishers que no es un array.
    { const { error } = await svc.from("social_accounts")
        .update({ publishers: { publisher: "zernio" } }).eq("id", cuenta.id);
      check(!!error, "publishers tiene que ser una lista, no un objeto suelto"); }
  }

  console.log("\n— Etapa 2: metricas, comentarios y anuncios (00086) —");
  { // Las cuatro tablas las escribe solo el servidor. Los anuncios los lee solo
    // Owner/Admin; las metricas y los comentarios, quien tenga `social.view` o
    // `dashboards.content.view` (00113, F78). Un Member comun no ve ninguna.
    const otro = await makeUser("otro-metricas");
    const { data: wsOtro } = await svc.from("workspaces")
      .insert({ name: "zz-test-metricas-ws", slug: `zz-test-metricas-${Date.now()}` }).select("id").single();
    await svc.from("workspace_members").insert({ workspace_id: wsOtro.id, user_id: otro.id, role: "owner" });

    const { data: cuenta } = await svc.from("social_accounts")
      .insert({ workspace_id: ws.id, platform: "threads", username: "zz-test-threads" })
      .select("id").single();
    const { data: pub } = await svc.from("social_posts").insert({
      workspace_id: ws.id, social_account_id: cuenta.id, platform: "threads",
      origin: "external", external_post_id: "zz-test-th-1",
    }).select("id").single();

    const hoy = new Date().toISOString().slice(0, 10);

    const { data: mPost } = await svc.from("social_post_metrics_daily").insert({
      workspace_id: ws.id, social_post_id: pub.id, date: hoy, views: 10, likes: 2,
    }).select("id").single();
    const { data: mCuenta } = await svc.from("social_account_metrics_daily").insert({
      workspace_id: ws.id, social_account_id: cuenta.id, date: hoy, followers: 100,
    }).select("id").single();
    const { data: comentario } = await svc.from("social_post_comments").insert({
      workspace_id: ws.id, social_post_id: pub.id, platform: "threads",
      external_comment_id: "zz-test-c-1", text: "Buenisimo", source: "webhook",
    }).select("id").single();
    const { data: ads } = await svc.from("meta_ads_insights_daily").insert({
      workspace_id: ws.id, ad_account_id: "act_zz", level: "campaign",
      object_id: "zz-camp-1", date: hoy, spend: 12.5,
    }).select("id").single();

    const tablas = [
      ["social_post_metrics_daily", mPost.id, "las metricas de un post"],
      ["social_account_metrics_daily", mCuenta.id, "las metricas de una cuenta"],
      ["social_post_comments", comentario.id, "un comentario"],
      ["meta_ads_insights_daily", ads.id, "un insight de anuncios"],
    ];

    for (const [tabla, id, que] of tablas) {
      check((await sees(admin, tabla, id)).seen, `un Admin ve ${que}`);
      check(!(await sees(member, tabla, id)).seen, `un Member NO ve ${que}`);
      check(!(await sees(otro, tabla, id)).seen, `otro workspace NO ve ${que}`);

      // Escribir es solo del servidor: ni el Admin del propio workspace.
      const { error } = await admin.client.from(tabla).insert({
        workspace_id: ws.id,
        ...(tabla === "social_post_metrics_daily" ? { social_post_id: pub.id, date: "2020-01-01" } : {}),
        ...(tabla === "social_account_metrics_daily" ? { social_account_id: cuenta.id, date: "2020-01-01" } : {}),
        ...(tabla === "social_post_comments"
          ? { platform: "threads", external_comment_id: "zz-test-falso" } : {}),
        ...(tabla === "meta_ads_insights_daily"
          ? { ad_account_id: "act_zz", level: "ad", object_id: "zz-falso", date: "2020-01-01" } : {}),
      });
      check(!!error, `ni un Admin escribe en ${tabla}: eso es del servidor`);
    }

    // F78 (00113): un rol personalizado lee metricas y comentarios por su
    // permiso, no por ser admin. `meta_ads_insights_daily` NO cambio: sigue
    // siendo solo de admins.
    for (const [clave, quien] of [
      ["social.view", "con social.view"],
      ["dashboards.content.view", "con dashboards.content.view"],
    ]) {
      const persona = await makeUser(`rol-${clave.replace(/\W/g, "-")}`);
      const { data: rol } = await svc.from("workspace_roles").insert({
        workspace_id: ws.id, name: `zz-test-rol-${clave}`,
        permissions: { keys: [clave], scopes: { leads: "own", conversations: "own" } },
      }).select("id").single();
      await svc.from("workspace_members").insert({
        workspace_id: ws.id, user_id: persona.id, role: "member", role_id: rol.id,
      });

      for (const [tabla, id, que] of tablas.slice(0, 3)) {
        check((await sees(persona, tabla, id)).seen, `un rol personalizado ${quien} ve ${que}`);
      }
      check(!(await sees(persona, "meta_ads_insights_daily", ads.id)).seen,
        `un rol personalizado ${quien} NO ve los anuncios`);
      const { error: escribe } = await persona.client.from("social_post_metrics_daily").insert({
        workspace_id: ws.id, social_post_id: pub.id, date: "2020-01-02",
      });
      check(!!escribe, `un rol personalizado ${quien} NO escribe metricas`);
    }

    { // Un permiso que no corresponde no abre nada.
      const ajeno = await makeUser("rol-sin-metricas");
      const { data: rol } = await svc.from("workspace_roles").insert({
        workspace_id: ws.id, name: "zz-test-rol-contenido",
        permissions: { keys: ["content.view", "content.create"], scopes: { leads: "own", conversations: "own" } },
      }).select("id").single();
      await svc.from("workspace_members").insert({
        workspace_id: ws.id, user_id: ajeno.id, role: "member", role_id: rol.id,
      });
      for (const [tabla, id, que] of tablas.slice(0, 3)) {
        check(!(await sees(ajeno, tabla, id)).seen, `un rol sin permiso de metricas NO ve ${que}`);
      }
    }

    // El unico de comentarios: el webhook y la relectura no lo duplican.
    { const { error } = await svc.from("social_post_comments").insert({
        workspace_id: ws.id, social_post_id: pub.id, platform: "threads",
        external_comment_id: "zz-test-c-1", text: "el mismo", source: "sync",
      });
      check(!!error, "el mismo comentario no se guarda dos veces"); }

    // Un dia repetido corrige la fila, no crea otra.
    { const { error } = await svc.from("social_post_metrics_daily").insert({
        workspace_id: ws.id, social_post_id: pub.id, date: hoy, views: 99,
      });
      check(!!error, "no hay dos filas de metricas del mismo post y dia"); }
  }

  console.log("\n— Correcciones: la media que ya vive en el proveedor (00093) —");
  { // `provider_media` recuerda que archivo nuestro corresponde a que URL de
    // Zernio. No hay nada secreto adentro, pero una fila de otro workspace
    // apuntaria a media que no es suya.
    const otro = await makeUser("otro-provider-media");
    const { data: wsOtro } = await svc.from("workspaces")
      .insert({ name: "zz-test-provider-media-ws", slug: `zz-test-pm-${Date.now()}` }).select("id").single();
    await svc.from("workspace_members").insert({ workspace_id: wsOtro.id, user_id: otro.id, role: "owner" });

    const { data: fila } = await svc.from("provider_media").insert({
      workspace_id: ws.id,
      publisher: "zernio",
      storage_path: `${ws.id}/zz-test/video.mp4`,
      size_bytes: 1024,
      provider_url: "https://cdn.zernio.test/zz-test.mp4",
    }).select("id").single();

    check((await sees(admin, "provider_media", fila.id)).seen, "un Admin ve la media subida de su workspace");
    check((await sees(member, "provider_media", fila.id)).seen, "un Member tambien: no hay nada secreto y ayuda a diagnosticar");
    check(!(await sees(otro, "provider_media", fila.id)).seen, "otro workspace NO la ve");

    { const { error } = await admin.client.from("provider_media").insert({
        workspace_id: ws.id, publisher: "zernio",
        storage_path: "zz-test/a-mano.mp4", provider_url: "https://cdn.zernio.test/a-mano.mp4",
      });
      check(!!error, "ni un Admin la escribe a mano: la sube el job"); }

    { const { error } = await svc.from("provider_media").insert({
        workspace_id: ws.id, publisher: "zernio",
        storage_path: `${ws.id}/zz-test/video.mp4`,
        provider_url: "https://cdn.zernio.test/otra.mp4",
      });
      check(!!error, "el mismo archivo no se anota dos veces para el mismo proveedor"); }
  }

  console.log("\n— Etapa 2: canal de email y adjuntos (00087) —");
  { // El email es un canal como cualquier otro: lo que se prueba es que su
    // bandeja respete las mismas reglas, y que los adjuntos no crucen
    // workspaces.
    const otro = await makeUser("otro-email");
    const { data: wsOtro } = await svc.from("workspaces")
      .insert({ name: "zz-test-email-ws", slug: `zz-test-email-${Date.now()}` }).select("id").single();
    await svc.from("workspace_members").insert({ workspace_id: wsOtro.id, user_id: otro.id, role: "owner" });

    const { data: chEmail, error: eEmail } = await svc.from("channels").insert({
      workspace_id: ws.id, platform: "email", provider: "resend",
      email_address: "zz-test@negocio.com", late_account_id: "email:zz-test@negocio.com",
      display_name: "zz-test@negocio.com", is_active: true,
    }).select("id").single();
    check(!eEmail && !!chEmail, "se puede crear un canal de email", eEmail?.message);

    // Uno solo por workspace: dos serian dos bandejas para la misma direccion.
    { const { error } = await svc.from("channels").insert({
        workspace_id: ws.id, platform: "email", provider: "resend",
        email_address: "otra@negocio.com", late_account_id: "email:otra@negocio.com",
      });
      check(!!error, "no se pueden tener dos canales de email en un workspace"); }

    { const { error } = await svc.from("channels").insert({
        workspace_id: wsOtro.id, platform: "email", provider: "resend",
        email_address: "zz-test@otro.com", late_account_id: "email:zz-test@otro.com",
      });
      check(!error, "pero otro workspace si puede tener el suyo", error?.message); }

    check((await sees(admin, "channels", chEmail.id)).seen, "un Admin ve el canal de email");
    check(!(await sees(otro, "channels", chEmail.id)).seen, "otro workspace NO ve el canal de email");

    // Los adjuntos: el primer segmento del path es el workspace.
    const archivo = new Blob([new Uint8Array([1, 2, 3])], { type: "application/pdf" });
    const rutaPropia = `${ws.id}/zz-test-email/guia.pdf`;

    await svc.storage.from("email-attachments").upload(rutaPropia, archivo, { upsert: true });

    { const { data, error } = await admin.client.storage.from("email-attachments").download(rutaPropia);
      check(!!data && !error, "un miembro del workspace descarga el adjunto", error?.message); }

    { const { data, error } = await otro.client.storage.from("email-attachments").download(rutaPropia);
      check(!data || !!error, "otro workspace NO puede descargar el adjunto"); }

    // Escribir es del servidor: no hay policy de INSERT para usuarios.
    { const { error } = await admin.client.storage.from("email-attachments")
        .upload(`${ws.id}/zz-test-email/falso.pdf`, archivo, { upsert: true });
      check(!!error, "ni un Admin sube un adjunto a mano: eso lo hace el receptor"); }

    await svc.storage.from("email-attachments").remove([rutaPropia]);
    await svc.from("channels").delete().eq("id", chEmail.id);
  }

  console.log("\n— La media del chat (00102): el bucket chat-media —");
  { // El bucket es privado y su policy mira el workspace del PRIMER segmento
    // del path. Si estuviera abierta a cualquier autenticado (como en un sistema anterior),
    // un usuario de otro negocio escucharia las notas de voz de este.
    //
    // Los chequeos se saltean solos si la 00102 todavia no se aplico: el script
    // tiene que poder correr antes de la migracion sin dar una falla falsa.
    const { data: buckets } = await svc.storage.listBuckets();
    const bucket = (buckets ?? []).find((b) => b.name === "chat-media");

    if (!bucket) {
      console.log("  ~ chat-media todavia no existe (falta aplicar la 00102): se saltea");
    } else {
      // Cada bloque arma su propio "otro": un usuario de OTRO workspace, que es
      // contra quien se prueba que la policy acote de verdad.
      const otro = await makeUser("otro-chat-media");

      check(bucket.public === false, "el bucket chat-media es privado");

      const archivo = new Blob([new Uint8Array([0x49, 0x44, 0x33])], { type: "audio/mpeg" });
      const rutaPropia = `${ws.id}/zz-test-chat-media/nota.mp3`;

      const { error: subida } = await svc.storage.from("chat-media").upload(rutaPropia, archivo, { upsert: true });
      check(!subida, "el service role sube el archivo (es quien lo copia del proveedor)", subida?.message);

      { const { data, error } = await admin.client.storage.from("chat-media").download(rutaPropia);
        check(!!data && !error, "un miembro del workspace escucha el audio", error?.message); }

      { const { data, error } = await otro.client.storage.from("chat-media").download(rutaPropia);
        check(!data || !!error, "otro workspace NO puede escucharlo"); }

      // Sin policies de escritura: subir y borrar son del servidor.
      { const { error } = await admin.client.storage.from("chat-media")
          .upload(`${ws.id}/zz-test-chat-media/falso.mp3`, archivo, { upsert: true });
        check(!!error, "ni un Admin sube a mano a chat-media"); }

      // Sin policy de DELETE, Storage NO devuelve error: simplemente no borra
      // nada. Asi que se afirma la propiedad que importa, que el archivo sigue
      // ahi, y no la forma en que Storage reporta el rechazo.
      { await admin.client.storage.from("chat-media").remove([rutaPropia]);
        const { data } = await svc.storage.from("chat-media").download(rutaPropia);
        check(!!data, "ni un Admin borra de chat-media: eso lo hace el cron de retencion"); }

      if (POST_00313) {
        // Un Member de alcance "solo lo asignado" no escucha lo de un chat que no ve; la banca, si.
        await setFlags(ws.id, { lead_scope_enabled: true, unassigned_leads_visible_to_members: false });
        await svc.from("contacts").update({ setter_id: null, vendedor_id: null }).eq("id", contact.id);
        await svc.from("conversations").update({ assigned_to: null }).eq("id", conv.id);
        const rutaConv = `${ws.id}/${conv.id}/zz-test-scope.mp3`;
        const rutaBanca = `${ws.id}/library/zz-test-scope.mp3`;
        await svc.storage.from("chat-media").upload(rutaConv, archivo, { upsert: true });
        await svc.storage.from("chat-media").upload(rutaBanca, archivo, { upsert: true });
        check(!(await seesConv(member)).seen, "(00313) el Member no ve la conversacion sin asignar");
        { const { data, error } = await member.client.storage.from("chat-media").download(rutaConv);
          check(!data || !!error, "(00313) un Member NO escucha el audio de un chat que no ve"); }
        { const { data, error } = await member.client.storage.from("chat-media").download(rutaBanca);
          check(!!data && !error, "(00313) un Member si lee la banca de recursos del negocio", error?.message); }
        await svc.from("contacts").update({ setter_id: member.id }).eq("id", contact.id);
        { const { data, error } = await member.client.storage.from("chat-media").download(rutaConv);
          check(!!data && !error, "(00313) asignado como setter, el Member escucha el audio", error?.message); }
        { const { data, error } = await admin.client.storage.from("chat-media").download(rutaConv);
          check(!!data && !error, "(00313) un Admin escucha todo su workspace", error?.message); }
        await svc.from("contacts").update({ setter_id: null }).eq("id", contact.id);
        await svc.storage.from("chat-media").remove([rutaConv, rutaBanca]);
      }

      await svc.storage.from("chat-media").remove([rutaPropia, `${ws.id}/zz-test-chat-media/falso.mp3`]);
    }
  }

  console.log("\n— Agenda (Etapa 4, 00095): perfiles y calendarios —");
  { // Lectura cruzada entre dos workspaces y entre un Member y otra persona.
    const otroWs = await makeUser("otro-agenda");
    const { data: wsB } = await svc.from("workspaces")
      .insert({ name: "zz-test-agenda-ws", slug: `zz-test-agenda-${Date.now()}` }).select("id").single();
    await svc.from("workspace_members").insert({ workspace_id: wsB.id, user_id: otroWs.id, role: "owner" });

    const { data: perfil } = await svc.from("scheduling_profiles").insert({
      workspace_id: ws.id, user_id: member.id, username: "zz-member", display_name: "Member", timezone: "America/Costa_Rica",
    }).select("id").single();
    const { data: connCal } = await svc.from("oauth_connections").insert({
      workspace_id: ws.id, provider: "google_calendar", user_id: member.id, external_account_id: "zz-sub",
      vault_secret_prefix: "oauth_google_calendar_zz", granted_scopes: [], account_label: "zz@example.test",
    }).select("id").single();
    const { data: cal } = await svc.from("calendars").insert({
      workspace_id: ws.id, connection_id: connCal.id, user_id: member.id, external_calendar_id: "primary", name: "Principal", access_role: "owner",
    }).select("id").single();

    check((await sees(member, "scheduling_profiles", perfil.id)).seen, "el Member ve su perfil de agenda");
    check((await sees(admin, "scheduling_profiles", perfil.id)).seen, "el Admin ve los perfiles del workspace");
    check(!(await sees(otroWs, "scheduling_profiles", perfil.id)).seen, "otro workspace no ve el perfil");
    check((await sees(member, "calendars", cal.id)).seen, "el Member ve su calendario");
    check((await sees(admin, "calendars", cal.id)).seen, "el Admin (manage_others) ve el calendario");
    check(!(await sees(otroWs, "calendars", cal.id)).seen, "otro workspace no ve el calendario");
    check((await sees(member, "oauth_connections", connCal.id)).seen, "el Member ve su propia conexion de Google Calendar");
    check(!(await sees(otroWs, "oauth_connections", connCal.id)).seen, "otro workspace no ve esa conexion");
  }

  console.log("\n— Pilares y ofertas (Contenido v3, 00116) —");
  { const otroWs = await makeUser("otro-taxonomia");
    const { data: wsC } = await svc.from("workspaces")
      .insert({ name: "zz-test-taxonomia-ws", slug: `zz-test-taxonomia-${Date.now()}` }).select("id").single();
    await svc.from("workspace_members").insert({ workspace_id: wsC.id, user_id: otroWs.id, role: "owner" });

    // Un rol personalizado con settings.general (pilares) y products.manage (productos): la policy mira el permiso, no el cargo.
    const gestor = await makeUser("gestor-taxonomia");
    const { data: rolGestor } = await svc.from("workspace_roles").insert({
      workspace_id: ws.id, name: "zz-test Gestor de contenido",
      permissions: { keys: ["settings.general", "products.manage"], scopes: { leads: "own", conversations: "own" } },
    }).select("id").single();
    await svc.from("workspace_members").insert({
      workspace_id: ws.id, user_id: gestor.id, role: "member", role_id: rolGestor.id,
    });

    for (const [tabla, singular, un, el] of [["content_pillars", "pilar", "un", "el"], ["products", "producto", "un", "el"]]) {
      const { data: fila, error: eAlta } = await admin.client.from(tabla)
        .insert({ workspace_id: ws.id, name: "zz-test Educativo" }).select("id").single();
      check(!eAlta && !!fila, `un Admin crea ${un} ${singular}`, eAlta?.message);
      if (!fila) continue;

      check((await sees(member, tabla, fila.id)).seen, `un Member LEE ${el} ${singular} (la elige al cargar una idea)`);
      check(!(await sees(otroWs, tabla, fila.id)).seen, `otro workspace NO ve ${el} ${singular}`);

      check(!!(await member.client.from(tabla).insert({ workspace_id: ws.id, name: "zz-test Colada" })).error,
        `un Member comun NO crea ${un} ${singular}`);
      { const { data: tocada } = await member.client.from(tabla)
          .update({ name: "zz-test Pisada" }).eq("id", fila.id).select("id");
        check((tocada ?? []).length === 0, `un Member comun NO renombra ${un} ${singular}`); }
      check(!!(await otroWs.client.from(tabla).insert({ workspace_id: ws.id, name: "zz-test Ajena" })).error,
        `otro workspace NO crea ${un} ${singular} en este`);

      { const { data: creada, error } = await gestor.client.from(tabla)
          .insert({ workspace_id: ws.id, name: "zz-test Del gestor" }).select("id").single();
        check(!error && !!creada, `un rol personalizado con settings.general y products.manage SI crea ${un} ${singular}`, error?.message); }

      // Archivar es un UPDATE, y es la unica forma de sacarlo de circulacion. En un
      // producto (00134) estado y archivado van juntos: archivar es dejarlo discontinuado.
      { const patch = tabla === "products"
          ? { archived_at: new Date().toISOString(), status: "discontinued" }
          : { archived_at: new Date().toISOString() };
        const { data: arch } = await admin.client.from(tabla).update(patch).eq("id", fila.id).select("id");
        check((arch ?? []).length === 1, `un Admin archiva ${el} ${singular}`); }

      // Sin policy de DELETE: PostgREST no devuelve error, simplemente no borra.
      await admin.client.from(tabla).delete().eq("id", fila.id);
      { const { data: sigue } = await svc.from(tabla).select("id, archived_at").eq("id", fila.id);
        check((sigue ?? []).length === 1, `ni un Admin BORRA ${un} ${singular}: archivar es la unica salida`); }

      // El nombre es unico entre los no archivados, y un archivado lo libera.
      { const { error } = await svc.from(tabla).insert({ workspace_id: ws.id, name: "  ZZ-TEST del gestor " });
        check(!!error, `el nombre no se repite entre ${el === "el" ? "los" : "las"} activ${el === "el" ? "os" : "as"} (${singular}; ignora mayusculas y espacios)`); }
      { const { error } = await svc.from(tabla).insert({ workspace_id: ws.id, name: "  ZZ-TEST EDUCATIVO" });
        check(!error, `${el === "el" ? "un" : "una"} ${singular} archivad${el === "el" ? "o" : "a"} libera su nombre`, error?.message); }
    }

    // Productos (00159): estado y archivado los hace cumplir la base, no solo la pantalla.
    // El precio ya no vive en el producto sino en su variante (00169): un precio negativo
    // se rechaza ahi (lo prueba verify-sales.mjs).
    check(!!(await svc.from("products").insert({ workspace_id: ws.id, name: "zz-test Estado malo", status: "pausado" })).error,
      "la base rechaza un estado que no es activo/inactivo/discontinuado");
    check(!!(await svc.from("products").insert({ workspace_id: ws.id, name: "zz-test Incoherente", status: "inactive" })).error,
      "la base rechaza un producto inactivo que no esta archivado (estado y archivado van juntos)");
    check(!!(await svc.from("products").insert({ workspace_id: ws.id, name: "zz-test Incoherente 2", archived_at: new Date().toISOString() })).error,
      "la base rechaza un producto activo que esta archivado");
    { const { data: p, error } = await svc.from("products")
        .insert({ workspace_id: ws.id, name: "zz-test Con tipo", product_type: "programa" }).select("product_type, status, archived_at").single();
      check(!error && p?.product_type === "programa" && p?.status === "active" && p?.archived_at === null,
        "un producto entra activo y sin archivar", error?.message); }

    // Un color que no es #rrggbb lo rechaza la base, no solo la pantalla.
    check(!!(await svc.from("content_pillars").insert({ workspace_id: ws.id, name: "zz-test Color malo", color: "rojo" })).error,
      "la base rechaza un color que no es #rrggbb");
    // La etapa del embudo y las redes son listas cerradas en la base.
    { const { data: i } = await svc.from("content_ideas").insert({ workspace_id: ws.id, title: "zz-test idea" }).select("id").single();
      check(!!(await svc.from("content_ideas").update({ funnel_stage: "xofu" }).eq("id", i.id)).error,
        "la base rechaza una etapa de embudo que no es tofu/mofu/bofu");
      check(!!(await svc.from("content_ideas").update({ platforms: ["facebook"] }).eq("id", i.id)).error,
        "la base rechaza una plataforma que no es de las cinco");
      check(!(await svc.from("content_ideas").update({ platforms: ["instagram", "tiktok"], funnel_stage: "tofu" }).eq("id", i.id)).error,
        "y acepta las validas"); }
  }

  console.log("\n— Historial del contacto: emails automaticos por contacto (00135) —");
  { // Antes email_log solo la leian Owner y Admin. Ahora un Member ve los emails
    // de los leads que PUEDE ver (el mismo scope de siempre), y de ningun otro.
    await setFlags(ws.id, { lead_scope_enabled: true, unassigned_leads_visible_to_members: false });
    const { data: cMio } = await svc.from("contacts")
      .insert({ workspace_id: ws.id, display_name: "zz-test email mio", setter_id: member.id }).select("id").single();
    const { data: cAjeno } = await svc.from("contacts")
      .insert({ workspace_id: ws.id, display_name: "zz-test email ajeno" }).select("id").single();
    const row = (contactId, subject) => ({
      workspace_id: ws.id, to_email: "zz-test@example.test", subject, kind: "flow",
      status: "sent", contact_id: contactId,
    });
    await svc.from("email_log").insert([
      row(cMio.id, "zz-test-email-del-lead-mio"),
      row(cAjeno.id, "zz-test-email-del-lead-ajeno"),
      row(null, "zz-test-email-del-sistema"),
    ]);
    const subjects = async (c) => {
      const { data } = await c.client.from("email_log").select("subject").like("subject", "zz-test-email-%");
      return new Set((data ?? []).map((r) => r.subject));
    };

    const delAdmin = await subjects(admin);
    check(delAdmin.size === 3, "el Admin sigue viendo todos los emails (la policy de siempre)");
    const delMember = await subjects(member);
    check(delMember.has("zz-test-email-del-lead-mio"), "el Member ve los emails de SU lead (aparecen en su historial)");
    check(!delMember.has("zz-test-email-del-lead-ajeno"), "el Member NO ve los emails de un lead que no puede ver");
    check(!delMember.has("zz-test-email-del-sistema"), "ni los emails del sistema, que no son de ningun contacto");

    // Otro workspace: nada, ni siquiera los de contactos que sabe que existen.
    const otro = await makeUser("otro-email-log");
    const { data: wsOtroLog } = await svc.from("workspaces")
      .insert({ name: "zz-test-emaillog-ws", slug: `zz-test-emaillog-${Date.now()}` }).select("id").single();
    await svc.from("workspace_members").insert({ workspace_id: wsOtroLog.id, user_id: otro.id, role: "owner" });
    check((await subjects(otro)).size === 0, "otro workspace NO ve ningun email de este");

    // Nadie escribe con su sesion: el envio siempre pasa por el servidor.
    check(!!(await member.client.from("email_log").insert(row(cMio.id, "zz-test-email-colado"))).error,
      "un Member NO puede inventar un registro de email");
    check(!!(await admin.client.from("email_log").insert(row(cMio.id, "zz-test-email-colado-admin"))).error,
      "ni un Admin: sin policy de INSERT");

    // El registro sobrevive al contacto (que se purga a los 30 dias).
    await svc.from("contacts").delete().eq("id", cAjeno.id);
    { const { data: queda } = await svc.from("email_log").select("contact_id").eq("subject", "zz-test-email-del-lead-ajeno");
      check((queda ?? []).length === 1 && queda[0].contact_id === null,
        "borrar el contacto NO borra el registro del email: queda sin contacto"); }
  }

  // @plantilla-desde(disenador)
  console.log("\n— Diseñador IA (00319, 00320): lectura por permiso, sin escritura con la sesion, hilos por canal —");
  { const doc = { v: 1, format: "sq", pages: [{ id: "pg_test0001", background: { type: "color", color: "#ffffff" }, elements: [] }] };
    const { data: d } = await svc.from("designs").insert({ workspace_id: ws.id, name: "zz-test diseño rls", format: "sq", doc, origin: "blank" }).select("id").single();
    const { data: t } = await svc.from("design_templates").insert({ workspace_id: ws.id, name: "zz-test plantilla rls", format: "sq", doc, origin: "blank" }).select("id").single();
    check((await sees(admin, "designs", d.id)).seen, "el Admin ve un diseño");
    check((await sees(member, "designs", d.id)).seen && (await sees(member, "design_templates", t.id)).seen, "el Member de sistema ve diseños y plantillas (designer.view, cambio aprobado M12)");
    check(!!(await member.client.from("designs").insert({ workspace_id: ws.id, name: "zz-test colado", format: "sq", doc, origin: "blank" })).error, "un Member NO escribe diseños con su sesion");
    check(!!(await admin.client.from("designs").insert({ workspace_id: ws.id, name: "zz-test colado admin", format: "sq", doc, origin: "blank" })).error, "ni un Admin: sin policy de INSERT (escriben las Server Actions)");
    const { count: upd } = await admin.client.from("designs").update({ name: "zz-test pisado" }, { count: "exact" }).eq("id", d.id);
    check((upd ?? 0) === 0, "ni un UPDATE con la sesion");
    const { data: threads } = await svc.from("ai_threads").insert([
      { workspace_id: ws.id, channel: "designer", subject_type: "design", subject_id: d.id },
      { workspace_id: ws.id, channel: "assistant", user_id: admin.id },
      { workspace_id: ws.id, channel: "portal", contact_id: contact.id },
    ]).select("id, channel");
    const byChannel = Object.fromEntries((threads ?? []).map((r) => [r.channel, r.id]));
    check((await sees(member, "ai_threads", byChannel.designer)).seen, "el Member ve el hilo del Diseñador IA");
    check(!(await sees(member, "ai_threads", byChannel.assistant)).seen, "el Member NO ve el hilo del asistente de otra persona");
    check((await sees(admin, "ai_threads", byChannel.assistant)).seen, "la persona dueña ve su hilo del asistente");
    // Servicios A1 (00352, F87): un hilo del portal lo ve quien ve el contacto (ai_threads_select_portal).
    check((await sees(admin, "ai_threads", byChannel.portal)).seen, "el Admin ve el hilo del portal (ve el contacto)");
    const memberSeesContact = (await sees(member, "contacts", contact.id)).seen;
    check((await sees(member, "ai_threads", byChannel.portal)).seen === memberSeesContact, "el Member ve el hilo del portal solo si ve el contacto");
    check(!!(await admin.client.from("ai_messages").insert({ workspace_id: ws.id, thread_id: byChannel.designer, role: "user", content: "zz-test" })).error, "nadie escribe mensajes de IA con su sesion");
    const otroDis = await makeUser("otro-disenador");
    const { data: wsOtroDis } = await svc.from("workspaces").insert({ name: "zz-test-disenador-ws", slug: `zz-test-disenador-${Date.now()}` }).select("id").single();
    await svc.from("workspace_members").insert({ workspace_id: wsOtroDis.id, user_id: otroDis.id, role: "owner" });
    check(!(await sees(otroDis, "designs", d.id)).seen, "otro workspace NO ve los diseños de este"); }
  // @plantilla-hasta(disenador)

  console.log("\n— Aislamiento entre workspaces —");
  { // el usuario de prueba tambien tiene el workspace propio que le crea el
    // trigger on_auth_user_created, asi que lo correcto es que vea exactamente
    // aquellos donde es miembro: ni uno mas.
    const { data: suyos } = await svc.from("workspace_members")
      .select("workspace_id").eq("user_id", member.id);
    const esperados = new Set((suyos ?? []).map((m) => m.workspace_id));
    const { data: visibles } = await member.client.from("workspaces").select("id");
    const vistos = new Set((visibles ?? []).map((w) => w.id));
    const demas = [...vistos].filter((id) => !esperados.has(id));
    check(demas.length === 0 && vistos.size === esperados.size,
      `el Member ve solo sus workspaces (${esperados.size})`,
      demas.length ? `vio ademas: ${demas.join(", ")}` : undefined); }
} catch (err) {
  fail(`error inesperado: ${err.message}`);
} finally {
  console.log("\n— Limpieza —");
  if (!(await runCleanup(svc))) failures++;
}
console.log(failures ? `\n${failures} FALLAS` : "\nTodo verde");
process.exitCode = failures ? 1 : 0;
