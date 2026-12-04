/**
 * Al publicar (o guardar desde un editor de pasos): los enlaces de los mensajes que no llevarían a ningún lado. Un enlace
 * a `{{service.id}}` o a un formulario sin publicar se frena con un mensaje claro (`lib/editor/system-links.ts`).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { linkProblemsForNodes, nodesUseFormLinks } from "@/lib/editor/system-links";

type Db = SupabaseClient<Database>;

export async function linkProblemsForGraph(db: Db, workspaceId: string, nodes: unknown[], options: { checkForms?: boolean } = {}): Promise<string[]> {
  let published: Set<string> | null = null;
  // Un editor de pasos guarda también lo que está apagado: ahí un formulario todavía sin publicar no frena.
  if (options.checkForms !== false && nodesUseFormLinks(nodes)) published = await publishedFormSlugs(db, workspaceId); // @plantilla-quitar(formularios)
  return linkProblemsForNodes(nodes, published);
}

// @plantilla-desde(formularios)
/** Los formularios que se pueden abrir con un link. Si la base no contesta, null: ese chequeo no se hace (no frena por un fallo). */
async function publishedFormSlugs(db: Db, workspaceId: string): Promise<Set<string> | null> {
  const { data, error } = await db.from("forms").select("slug").eq("workspace_id", workspaceId).eq("status", "published").not("current_version_id", "is", null);
  if (error) {
    console.error("[publicar] no pude leer los formularios publicados:", error.message);
    return null;
  }
  return new Set((data ?? []).map((f) => String(f.slug).toLowerCase()));
}
// @plantilla-hasta(formularios)
