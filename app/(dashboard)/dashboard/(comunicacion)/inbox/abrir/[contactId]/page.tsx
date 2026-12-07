import Link from "next/link";
import { redirect } from "next/navigation";
import { getPermissionContext } from "@/lib/auth/guards";
import { createServiceClient } from "@/lib/supabase/server";
import { openContactWhatsappChat } from "@/lib/inbox/open-contact-whatsapp";
import { firstParam } from "@/lib/url-params";
import { PageHeader } from "@/components/page-header";

/**
 * El link `{{contact.inbox_link}}` (por ejemplo, en el aviso al closer cuando alguien agenda): lleva al chat de
 * WhatsApp de ese contacto en la bandeja, desde el número del negocio. Si todavía no hay chat (agendó y nunca
 * escribió), lo abre vacío, sin mandarle nada (`openContactWhatsappChat`, lo mismo que el botón del teléfono en
 * una reunión).
 *
 * - El contacto se lee con la SESIÓN: la RLS decide si la persona lo ve. El workspace sale de la sesión.
 * - Antes de abrir nada se busca un chat de WhatsApp que la persona ya vea; si hay, se va directo.
 * - Sin sesión, el middleware manda a entrar y vuelve acá: un lector de vista previa nunca abre un chat.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const chatHref = (conversationId: string) => `/dashboard/inbox?c=${conversationId}`;

export default async function OpenContactChatPage({
  params,
  searchParams,
}: {
  params: Promise<{ contactId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { contactId } = await params;
  const canal = firstParam((await searchParams).canal) ?? null;
  if (!UUID.test(contactId ?? "") || (canal !== null && !UUID.test(canal))) return <Problem message="El link no es válido." />;

  const ctx = await getPermissionContext();
  const { data: contact } = await ctx.supabase
    .from("contacts")
    .select("id, display_name")
    .eq("id", contactId)
    .eq("workspace_id", ctx.workspace.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!contact) return <Problem message="No encontré ese contacto, o tu rol no te deja verlo." />;

  // Un chat de WhatsApp que la persona ya ve (la RLS decide), el más reciente. Con `?canal=`, el de ese número.
  let visible = ctx.supabase
    .from("conversations")
    .select("id, channels!inner(platform)")
    .eq("workspace_id", ctx.workspace.id)
    .eq("contact_id", contact.id)
    .eq("channels.platform", "whatsapp")
    .is("deleted_at", null);
  if (canal) visible = visible.eq("channel_id", canal);
  const { data: existing } = await visible.order("last_message_at", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
  if (existing) redirect(chatHref(existing.id));

  const service = await createServiceClient();
  const result = await openContactWhatsappChat(service, {
    workspaceId: ctx.workspace.id,
    permissions: ctx.permissions,
    contactId: contact.id,
    channelId: canal,
  });

  if (!result.ok) return <Problem message={result.error} contactId={contact.id} />;
  if ("pickChannel" in result) {
    return (
      <Shell>
        <p className="text-sm text-muted-foreground">¿Desde qué número de WhatsApp le querés escribir a {contact.display_name || "este contacto"}?</p>
        <ul className="mt-4 space-y-2">
          {result.pickChannel.map((c) => (
            <li key={c.id}>
              <Link href={`/dashboard/inbox/abrir/${contact.id}?canal=${c.id}`} className="block rounded-md border border-border px-3 py-2 text-sm hover:bg-muted">
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      </Shell>
    );
  }

  // El chat recién abierto: se comprueba que la persona lo vea (puede estar asignado a otra persona).
  const { data: seen } = await ctx.supabase.from("conversations").select("id").eq("id", result.conversationId).maybeSingle();
  if (!seen) return <Problem message="El chat existe, pero tu rol no te deja verlo (puede estar asignado a otra persona). Pedile a un Admin que te lo asigne." contactId={contact.id} />;
  redirect(chatHref(result.conversationId));
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Abrir chat" />
      <div className="mx-auto w-full max-w-md p-6">{children}</div>
    </div>
  );
}

function Problem({ message, contactId }: { message: string; contactId?: string }) {
  return (
    <Shell>
      <p className="text-sm">{message}</p>
      <div className="mt-4 flex flex-wrap gap-3 text-sm">
        {contactId ? (
          <Link href={`/dashboard/contacts/${contactId}`} className="text-primary-ink underline">
            Ir a la ficha del contacto
          </Link>
        ) : null}
        <Link href="/dashboard/inbox" className="text-primary-ink underline">
          Ir a la bandeja
        </Link>
      </div>
    </Shell>
  );
}
