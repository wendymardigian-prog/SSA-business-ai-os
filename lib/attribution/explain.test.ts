import { describe, expect, it } from "vitest";
import cases from "./meta-match.cases.json";
import { describeMatchMethod } from "./meta-match-reasons";
import { REVIEW_METHODS } from "./meta-match";
import { EMPTY_META_NAMES, type MetaNames } from "./meta-names";
import { TOUCH_CHANNEL_LABELS, TOUCH_ORIGIN_LABELS, explainAttribution, explainTouch, type ExplainTouchRow } from "./explain";

const touch = (over: Partial<ExplainTouchRow> = {}): ExplainTouchRow => ({
  id: "t1",
  occurred_at: "2026-01-10T15:00:00Z",
  origin: "form",
  source: "facebook",
  medium: "paid_social",
  campaign: "Lanzamiento",
  content_label: "Video 1",
  term: null,
  channel: "paid",
  content_post_id: null,
  fbclid: "abc",
  meta_campaign_id: "c1",
  meta_adset_id: "s1",
  meta_ad_id: "a1",
  meta_match_status: "matched",
  meta_match_method: "ad_id",
  meta_match_reason: null,
  ...over,
});

const NAMES: MetaNames = { campaigns: { c1: "Lanzamiento" }, adsets: { s1: "Público frío" }, ads: { a1: "Video 1" } };

describe("explainTouch", () => {
  it("dice cómo llegó, por qué canal y cómo se vinculó con el anuncio", () => {
    const e = explainTouch(touch(), NAMES, "UTC");
    expect(e.como_llego).toBe("Respuesta de un formulario");
    expect(e.canal).toBe("pago (publicidad)");
    expect(e.anuncio).toMatchObject({ estado: "Vinculado", vinculo: "Lanzamiento › Público frío › Video 1", como_se_vinculo: "por el id del anuncio", para_revisar: false });
    expect(e.trae_id_de_clic_de_facebook).toBe(true);
  });

  it("sin permiso para ver el catálogo, muestra los ids", () => {
    expect(explainTouch(touch(), EMPTY_META_NAMES, "UTC").anuncio.vinculo).toBe("Campaña c1 › Conjunto s1 › Anuncio a1");
  });

  it("un vínculo por parecido queda para revisar", () => {
    for (const method of REVIEW_METHODS) expect(explainTouch(touch({ meta_match_method: method }), NAMES, "UTC").anuncio.para_revisar).toBe(true);
  });

  it("sin vincular, da los motivos en palabras", () => {
    const e = explainTouch(touch({ meta_match_status: "unmatched", meta_match_method: null, meta_match_reason: "fbclid_only", meta_ad_id: null, meta_adset_id: null, meta_campaign_id: null }), NAMES, "UTC");
    expect(e.anuncio.estado).toBe("Sin vincular");
    expect(e.anuncio.motivos[0]).toMatch(/id de clic de Facebook/);
  });

  it("un toque orgánico no trae datos de un anuncio", () => {
    const e = explainTouch(touch({ origin: "dm", channel: "organic", meta_match_status: "none", meta_match_method: null, meta_ad_id: null, meta_adset_id: null, meta_campaign_id: null }), NAMES, "UTC");
    expect(e.anuncio.estado).toBe("No trae datos de un anuncio");
    expect(e.canal).toBe("orgánico");
  });

  it("tiene frase para cada método que devuelve la regla de vinculación", () => {
    const methods = new Set<string>();
    for (const c of (cases as { cases: Array<{ expected?: { method?: string | null } }> }).cases) if (c.expected?.method) methods.add(c.expected.method);
    for (const m of methods) expect(describeMatchMethod(m), m).not.toBeNull();
  });

  it("tiene etiqueta para cada origen y canal de un toque", () => {
    for (const o of ["dm", "comment", "booking", "form", "manual", "import", "webhook", "link_click", "whatsapp_group"]) expect(TOUCH_ORIGIN_LABELS[o]).toBeTruthy();
    for (const c of ["organic", "paid", "referral", "direct"]) expect(TOUCH_CHANNEL_LABELS[c]).toBeTruthy();
  });
});

describe("explainAttribution", () => {
  it("el primero es el más viejo y el último el más reciente", () => {
    const e = explainAttribution(
      [touch({ id: "b", occurred_at: "2026-02-01T00:00:00Z", origin: "booking" }), touch({ id: "a", occurred_at: "2026-01-01T00:00:00Z", origin: "dm" })],
      NAMES,
      "UTC",
    );
    expect(e.total_toques).toBe(2);
    expect(e.primer_toque?.como_llego).toBe("Mensaje directo");
    expect(e.ultimo_toque?.como_llego).toBe("Reunión agendada");
    expect(e.toques[0].como_llego).toBe("Reunión agendada");
  });

  it("sin toques lo explica", () => {
    const e = explainAttribution([], NAMES, "UTC");
    expect(e.total_toques).toBe(0);
    expect(e.nota).toMatch(/no tiene toques/);
  });

  it("respeta el tope y avisa cuántos hay", () => {
    const many = Array.from({ length: 30 }, (_, i) => touch({ id: `t${String(i).padStart(2, "0")}`, occurred_at: `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z` }));
    const e = explainAttribution(many, NAMES, "UTC", 10);
    expect(e.total_toques).toBe(30);
    expect(e.mostrados).toBe(10);
  });
});
