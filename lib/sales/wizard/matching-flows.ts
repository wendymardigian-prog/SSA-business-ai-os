/**
 * «Qué va a pasar», paso 3 del asistente de venta: qué automatizaciones de «Venta creada» van a correr con
 * esta venta. PURO: lo calcula el navegador con los disparadores que leyó el servidor (`loadWizardConfig`).
 *
 * Usa la MISMA regla que el motor (`salesEventMatches`), con el evento que va a emitir la venta. Lo que el
 * asistente todavía no puede saber (de qué campaña o anuncio vino, el tipo de atribución, el «Solo si…») no
 * se adivina: se evalúa sin eso y la automatización sale con «si se cumplen sus condiciones».
 */
import { salesEventMatches } from "@/lib/sales/automation/triggers";

/** Un disparador «Venta creada» activo de una automatización publicada. */
export interface SaleCreatedFlow {
  flowId: string;
  name: string;
  config: Record<string, unknown>;
  /** Tiene «Solo si…»: depende de datos que se miran recién al guardar. */
  hasOnlyIf: boolean;
}

export interface SaleDraftForFlows {
  productId: string | null;
  variantId: string | null;
  financing: string;
  finalAmount: number;
  saleStatus: string;
  vendedorId: string | null;
  setterId: string | null;
}

export interface MatchingFlow {
  name: string;
  /** true = depende de algo que el asistente no sabe (atribución, «Solo si…»). */
  conditional: boolean;
}

/** Los filtros que el asistente no conoce todavía: se evalúan aparte. */
const UNKNOWN_FILTERS = ["utm_sources", "utm_mediums", "utm_campaign_contains", "attribution_types"] as const;

function hasValue(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  return typeof v === "string" ? v.trim().length > 0 : v != null;
}

export function matchingSaleFlows(flows: readonly SaleCreatedFlow[], draft: SaleDraftForFlows): MatchingFlow[] {
  const payload: Record<string, unknown> = {
    product_id: draft.productId,
    variant_id: draft.variantId,
    financing_type: draft.financing,
    final_amount: draft.finalAmount,
    sale_status: draft.saleStatus,
    vendedor_id: draft.vendedorId,
    setter_id: draft.setterId,
  };
  const out: MatchingFlow[] = [];
  const seen = new Set<string>();
  for (const flow of flows) {
    const config = { ...flow.config };
    let unknown = false;
    for (const key of UNKNOWN_FILTERS) {
      if (hasValue(config[key])) unknown = true;
      delete config[key];
    }
    if (!salesEventMatches("sale_created", config, payload)) continue;
    // Una automatización con dos disparadores que coinciden corre UNA vez: se nombra una vez.
    if (seen.has(flow.flowId)) continue;
    seen.add(flow.flowId);
    out.push({ name: flow.name, conditional: unknown || flow.hasOnlyIf });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Cómo se nombra cada una en el resumen. */
export function matchingFlowLabels(flows: readonly MatchingFlow[]): string[] {
  return flows.map((f) => (f.conditional ? `${f.name} (si se cumplen sus condiciones)` : f.name));
}
