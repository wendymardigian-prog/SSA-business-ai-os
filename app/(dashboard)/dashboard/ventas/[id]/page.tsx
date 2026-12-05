import { notFound } from "next/navigation";
import { SaleContracts } from "@/components/sales/sale-contracts";
import { SaleDetail, type SaleDetailData } from "@/components/sales/sale-detail";
import { buildOriginViews, loadOriginParts } from "@/lib/sales/attribution-load";
import { RelatedCommissions } from "@/components/commissions/related-commissions";
import { loadSaleCommissions } from "@/lib/commissions/screen-load";
import { loadSaleContracts } from "@/lib/sales/contracts-load";
import { createServiceClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/auth/guards";
import { saleNumbers } from "@/lib/sales/detail";
import { loadWizardConfig } from "@/lib/sales/wizard/load";
import { resolveViewerTimezone } from "@/lib/user-timezone";
import { getWorkspaceMembers } from "@/lib/workspace-members";
import { snapshotText } from "@/lib/sales/sale-text";
import { loadAffiliateOf } from "@/lib/affiliates/load";
import { isModuleEnabled } from "@/lib/services/module"; // @plantilla-quitar(servicios)
import { loadContactServices } from "@/lib/services/screens/load-services"; // @plantilla-quitar(servicios)
import { loadNewServiceOptions } from "@/lib/services/screens/load-new-service"; // @plantilla-quitar(servicios)
import { ServicesSection } from "@/components/services/clients/services-section"; // @plantilla-quitar(servicios)
import { serviceHref } from "@/lib/services/screens/record-url"; // @plantilla-quitar(servicios)
import { loadSaleService } from "@/lib/sales/sale-service"; // @plantilla-quitar(servicios)

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * La ficha de una venta (F26). Se lee con el cliente del usuario: si la RLS (`can_see_sale`)
 * no deja ver la venta, es un 404 (no se confirma que exista).
 */
export default async function VentaPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ crearServicio?: string }> }) {
  const ctx = await requirePermission("sales.view");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, workspace } = ctx;

  const { data: sale } = await supabase
    .from("sales")
    .select("id, contact_id, status, financing_type, subscription_interval, base_amount, discount_amount, final_amount, discount_reason, product_snapshot, product_variant_id, setter_id, vendedor_id, attribution, attribution_touch_id, attribution_type, booking_id, service_starts_at, sale_date, notes, plan_unbalanced, cancellation_reason, subscription_cancel_reason, created_at, updated_at")
    .eq("id", id)
    .eq("workspace_id", workspace.id)
    .maybeSingle();
  if (!sale) notFound();

  const service = await createServiceClient();
  const [payments, contact, members, timeZone, booking, wizard, contracts, saleCommissions] = await Promise.all([
    supabase.from("payments").select("id, type, status, amount, due_date, original_due_date, paid_on, delay_days, payment_method, provider_fee_amount, provider_fee_percent, provider_fee_fixed, receipt_path, reschedule_count, notes").eq("sale_id", id).order("due_date", { ascending: true }).order("created_at", { ascending: true }),
    supabase.from("contacts").select("id, display_name, email, phone").eq("id", sale.contact_id).maybeSingle().then((r) => r.data),
    getWorkspaceMembers(workspace.id),
    resolveViewerTimezone(workspace.timezone),
    sale.booking_id ? supabase.from("bookings").select("id, start_at, title").eq("id", sale.booking_id).maybeSingle().then((r) => r.data) : Promise.resolve(null),
    loadWizardConfig(ctx),
    // La venta ya se comprobó con la sesión de quien mira: las firmas se leen con el cliente de servicio.
    loadSaleContracts(service, workspace.id, id),
    // Las comisiones de la venta (Extra I, F62): solo con `commissions.view` y las que la RLS deja ver a quien mira.
    loadSaleCommissions(ctx, id),
  ]);

  const rows = payments.data ?? [];
  const names = Object.fromEntries(members.map((m) => [m.userId, m.name]));

  // De donde vino (F49): el toque, la pieza con su responsable, el anuncio y quien refirio, con la sesion de quien
  // mira. Un fallo aca no tumba la ficha: la venta cae a su copia congelada.
  const canViewAds = ctx.can("dashboards.ads.view");
  const originParts = await loadOriginParts(supabase, {
    workspaceId: workspace.id,
    touchIds: sale.attribution_touch_id ? [sale.attribution_touch_id] : [],
    memberNames: new Map(Object.entries(names)),
    canViewAds,
    withThumbnails: true,
  });
  const origin = buildOriginViews([sale], originParts, canViewAds)[sale.id];
  const data: SaleDetailData = {
    sale: { ...sale, product: snapshotText(sale.product_snapshot) },
    payments: rows,
    numbers: saleNumbers(sale.final_amount, rows),
    contact: contact ? { id: contact.id, name: contact.display_name || contact.email || "Sin nombre", email: contact.email ?? null, phone: contact.phone ?? null } : null,
    booking: booking ? { id: booking.id, startAt: booking.start_at, title: booking.title } : null,
    names,
    members: wizard.members,
    timeZone,
    today: wizard.today,
    canManage: ctx.can("sales.manage"),
    canManagePayments: ctx.can("payments.manage"),
    canDelete: ctx.can("sales.delete"),
    canDeletePayments: ctx.can("payments.delete"),
    enabledMethods: wizard.enabledMethods,
    methods: wizard.methods,
    origin,
    canAdjustCommissions: ctx.can("commissions.manage"),
  };

  const closed = ["cancelled", "refunded", "subscription_cancelled"].includes(sale.status);
  // @plantilla-desde(servicios)
  // Si la venta ya tiene su servicio, la fecha de inicio es la del servicio (se cambia desde su ficha). La venta ya se
  // comprobó con la sesión: el servicio se lee con el cliente de servicio, del negocio de la sesión.
  const linkedService = await loadSaleService(service, workspace.id, sale.id);
  if (linkedService) {
    const canOpen = isModuleEnabled(workspace as { services_enabled?: boolean | null }) && ctx.can("services.view");
    data.saleService = { startsOn: linkedService.startsOn, href: canOpen ? serviceHref(linkedService.id) : null };
  }
  // F33: la seccion «Servicio» de la venta, solo con el modulo prendido y services.view.
  let servicesSection: React.ReactNode = undefined;
  if (isModuleEnabled(workspace as { services_enabled?: boolean | null }) && ctx.can("services.view")) {
    const svc = (await loadContactServices(supabase, workspace.id, sale.contact_id)).filter((s) => s.sale_id === sale.id || false);
    const team = await getWorkspaceMembers(workspace.id);
    servicesSection = (
      <ServicesSection
        title="Servicio"
        services={svc.map((s) => ({ id: s.id, label: `${s.product_snapshot?.product_name ?? ""}${s.product_snapshot?.variant_name ? ` · ${s.product_snapshot.variant_name}` : ""}`, status: s.status, light: s.light, phaseName: s.phase_name }))}
        canCreate={ctx.can("services.create")}
        options={ctx.can("services.create") ? await loadNewServiceOptions(supabase, workspace.id, team, ctx.can("services.create_off_rule"), (workspace as { timezone?: string | null }).timezone) : { products: [], members: [], canOffRule: false }}
        preset={{ contactId: sale.contact_id, contactName: contact?.display_name ?? "", saleId: sale.id, variantId: sale.product_variant_id }}
        openOnMount={(await searchParams)?.crearServicio === "1"}
      />
    );
  }
  // @plantilla-hasta(servicios)
  // El afiliado de la venta (Servicios A1, F74/F104): la venta ya se comprobó con la sesión; el nombre se resuelve con el
  // cliente de servicio, del negocio de la sesión.
  const affiliateRecord = await loadAffiliateOf(service, workspace.id, "sale", sale.id, members.map((m) => ({ userId: m.userId, name: m.name })));
  return (
    <SaleDetail
      data={data}
      wizard={wizard}
      affiliate={{ record: affiliateRecord, canAssign: ctx.can("affiliates.assign") }}
      services={servicesSection} // @plantilla-quitar(servicios)
      commissions={
        // Quien ve solo las suyas y no tiene ninguna en esta venta no ve la sección: "no se generó ninguna" sería engañoso.
        saleCommissions && !(ctx.scope("commissions") !== "all" && saleCommissions.items.length === 0) ? (
          <RelatedCommissions list={saleCommissions} variant="sale" saleId={sale.id} />
        ) : undefined
      }
      contracts={
        <SaleContracts
          saleId={sale.id}
          data={contracts}
          canManage={ctx.can("sales.manage")}
          canViewForms={ctx.can("forms.view")}
          canManageForms={ctx.can("forms.manage")}
          saleOpen={!closed}
          timeZone={timeZone}
        />
      }
    />
  );
}
