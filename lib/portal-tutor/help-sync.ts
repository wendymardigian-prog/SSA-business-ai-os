// @plantilla-quitar(servicios)
/**
 * La Ayuda del portal en el tutor (00560). El portal publica su centro de ayuda en `/ayuda` y la lista de artículos,
 * con el texto de cada uno, en `/ayuda/articulos.json`. Acá se copia a Conocimiento: un documento por artículo, con la
 * etiqueta `portal-ayuda` y `source_filename = 'ayuda/<id>'`. Así el tutor de cada programa puede responder «¿cómo
 * entro?» o «¿dónde veo la grabación?» con el artículo, y la cita lleva al estudiante a la página de la Ayuda.
 *
 * - Solo se reindexa lo que cambió (título o texto distinto, o un documento que quedó con error): lo demás no cuesta.
 * - Un artículo que el portal ya no publica se borra (borrado suave, como «Eliminar» en Conocimiento).
 * - Si el portal no responde o la lista llega vacía o rota, no se toca nada.
 *
 * Corre todos los días con el barrido de Servicios (`svc_daily`) y con «Actualizar la ayuda» en la tarjeta «Base de
 * conocimiento» del Asistente IA. La dirección del portal es la cargada en el negocio (`portal_settings.host`).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { loadPortalHost, portalUrl } from "@/lib/portal-admin/load";
import { safeFetch } from "@/lib/net/safe-fetch";
import { chunkMarkdown } from "@/lib/knowledge/chunk";
import { indexText } from "@/lib/knowledge/index-text";
import { isEmbeddingProviderConnected } from "@/lib/knowledge/embeddings";

type Db = SupabaseClient<Database>;

export const HELP_TAG = "portal-ayuda";
export const HELP_PATH = "/ayuda/articulos.json";
const HELP_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_ARTICLES = 300;
const MAX_TEXT = 40_000;
const MAX_BYTES = 4 * 1024 * 1024;

export interface HelpArticle {
  id: string;
  title: string;
  area: string;
  description: string;
  text: string;
}

export interface HelpDocRow {
  id: string;
  source_filename: string | null;
  title: string;
  content_md: string | null;
  status: string;
}

export type HelpSyncResult =
  | { status: "ok"; added: number; updated: number; unchanged: number; removed: number; failed: number }
  | { status: "no_host" | "no_embeddings" | "unreachable" | "invalid" };

/** Lee la lista del portal. Devuelve null si no es la forma esperada (se descarta entera: nunca a medias). */
export function parseHelpPayload(raw: unknown): HelpArticle[] | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { version?: unknown; articles?: unknown };
  if (r.version !== 1 || !Array.isArray(r.articles) || r.articles.length === 0 || r.articles.length > MAX_ARTICLES) return null;
  const out: HelpArticle[] = [];
  const ids = new Set<string>();
  for (const a of r.articles) {
    if (!a || typeof a !== "object") return null;
    const x = a as Record<string, unknown>;
    const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null);
    const id = typeof x.id === "string" && HELP_ID.test(x.id) && x.id.length <= 80 ? x.id : null;
    const title = str(x.title, 200);
    const text = str(x.text, MAX_TEXT);
    if (!id || !title || !text || ids.has(id)) return null;
    ids.add(id);
    out.push({ id, title, area: str(x.area, 120) ?? "", description: str(x.description, 400) ?? "", text });
  }
  return out;
}

/** El texto que se guarda e indexa: el título, el área y la descripción arriba, para que cada trozo tenga contexto. */
export function helpMarkdown(a: HelpArticle): string {
  const head = [`# ${a.title}`, [a.area && `Ayuda del portal · ${a.area}`, a.description].filter(Boolean).join(" — ")].filter(Boolean);
  return `${head.join("\n\n")}\n\n${a.text}`;
}

export const helpFilename = (id: string) => `ayuda/${id}`;

/** Qué hacer con cada artículo: crear, reindexar (cambió o quedó con error), dejar, o borrar (ya no está en el portal). */
export function planHelpSync(existing: HelpDocRow[], articles: HelpArticle[]) {
  const byFile = new Map<string, HelpDocRow>();
  const extra: HelpDocRow[] = [];
  for (const d of existing) {
    if (!d.source_filename || byFile.has(d.source_filename)) extra.push(d);
    else byFile.set(d.source_filename, d);
  }
  const add: HelpArticle[] = [];
  const update: Array<{ article: HelpArticle; documentId: string }> = [];
  let unchanged = 0;
  const wanted = new Set<string>();
  for (const a of articles) {
    const file = helpFilename(a.id);
    wanted.add(file);
    const d = byFile.get(file);
    if (!d) add.push(a);
    else if (d.title !== a.title || d.content_md !== helpMarkdown(a) || d.status !== "ready") update.push({ article: a, documentId: d.id });
    else unchanged++;
  }
  const remove = [...extra, ...[...byFile.values()].filter((d) => !wanted.has(d.source_filename as string))].map((d) => d.id);
  return { add, update, unchanged, remove };
}

export async function syncPortalHelp(db: Db, workspaceId: string, options: { fetchImpl?: typeof fetch } = {}): Promise<HelpSyncResult> {
  const { host } = await loadPortalHost(db, workspaceId);
  if (!host) return { status: "no_host" };
  if (!(await isEmbeddingProviderConnected(workspaceId, db))) return { status: "no_embeddings" };

  let articles: HelpArticle[] | null = null;
  try {
    const res = await safeFetch(portalUrl(host, HELP_PATH), { method: "GET", headers: { accept: "application/json" } }, { timeoutMs: 15_000, maxBytes: MAX_BYTES, fetchImpl: options.fetchImpl });
    if (!res.ok || res.truncated) return { status: "unreachable" };
    articles = parseHelpPayload(JSON.parse(res.text));
  } catch {
    return { status: "unreachable" };
  }
  if (!articles) return { status: "invalid" };

  const { data, error } = await db
    .from("knowledge_base")
    .select("id, source_filename, title, content_md, status")
    .eq("workspace_id", workspaceId)
    .contains("tags", [HELP_TAG])
    .is("deleted_at", null)
    .is("program_item_id" as never, null as never);
  if (error) throw new Error(`help-sync: no pude leer los artículos guardados (${error.code})`);
  const plan = planHelpSync((data ?? []) as HelpDocRow[], articles);

  let failed = 0;
  const index = async (a: HelpArticle, replaceDocumentId: string | null) => {
    const markdown = helpMarkdown(a);
    const out = await indexText(db, {
      workspaceId,
      title: a.title,
      tags: [HELP_TAG],
      internalOnly: false,
      sourceFilename: helpFilename(a.id),
      sourceMime: "text/markdown",
      sourceKind: "text",
      sourceUrl: portalUrl(host, `/ayuda/${a.id}`),
      contentMd: markdown,
      chunks: chunkMarkdown(markdown).map((c) => c.content),
      replaceDocumentId,
    });
    if (out.status !== "ready") failed++;
  };
  for (const a of plan.add) await index(a, null);
  for (const u of plan.update) await index(u.article, u.documentId);

  if (plan.remove.length > 0) {
    const { error: delErr } = await db.from("knowledge_base").update({ deleted_at: new Date().toISOString() }).in("id", plan.remove).eq("workspace_id", workspaceId);
    if (delErr) throw new Error(`help-sync: no pude sacar los artículos viejos (${delErr.code})`);
  }
  return { status: "ok", added: plan.add.length, updated: plan.update.length, unchanged: plan.unchanged, removed: plan.remove.length, failed };
}

/** ¿El negocio tiene algún tutor de programa prendido? Sin tutor, el barrido diario no trae la Ayuda. */
export async function workspaceHasTutor(db: Db, workspaceId: string): Promise<boolean> {
  const { data } = await db
    .from("agents")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("type" as never, "student_tutor" as never)
    .eq("is_enabled", true)
    .is("deleted_at", null)
    .limit(1);
  return (data ?? []).length > 0;
}

/** Lo que ve el equipo al tocar «Actualizar la ayuda». */
export function helpSyncMessage(r: HelpSyncResult): { ok: boolean; message: string } {
  switch (r.status) {
    case "no_host":
      return { ok: false, message: "Falta la dirección del portal: cargala en los ajustes del portal y volvé a probar." };
    case "no_embeddings":
      return { ok: false, message: "Falta conectar Voyage AI (Conocimiento) para que el tutor pueda leer la Ayuda." };
    case "unreachable":
      return { ok: false, message: "El portal no respondió. Probá de nuevo en unos minutos." };
    case "invalid":
      return { ok: false, message: "La lista de artículos del portal llegó incompleta: no se cambió nada." };
    case "ok": {
      const changed = r.added + r.updated;
      const parts = [
        changed > 0 ? `${changed} artículo${changed === 1 ? "" : "s"} actualizado${changed === 1 ? "" : "s"}` : "Todo estaba al día",
        r.removed > 0 ? `${r.removed} quitado${r.removed === 1 ? "" : "s"}` : null,
        r.failed > 0 ? `${r.failed} no se pudo procesar (se reintenta mañana)` : null,
      ].filter(Boolean);
      return { ok: r.failed === 0, message: `${parts.join(" · ")}.` };
    }
  }
}
