/**
 * La atribución de UN contacto, explicada para el asistente del equipo («¿por qué este lead quedó en esta campaña?»).
 * PURO: recibe los toques que la persona ya pudo leer con su sesión y los nombres del catálogo de Meta, y devuelve lo
 * mismo que muestra la ficha, en palabras: de dónde llegó cada vez, por qué canal y cómo se vinculó con el anuncio.
 *
 * Nunca devuelve la URL de entrada completa ni los ids de clic: pueden traer datos de la persona y al modelo no le hacen
 * falta para explicar. El cómo se vinculó sale de `metaLinkFromTouch` (las mismas frases que la pantalla).
 */
import { metaLinkFromTouch, metaLinkLine, type MatchTouch } from "./meta-link";
import { isReviewMethod } from "./meta-match";
import type { MetaNames } from "./meta-names";

export interface ExplainTouchRow extends MatchTouch {
  occurred_at: string;
  origin: string;
  source: string;
  medium: string | null;
  campaign: string | null;
  content_label: string | null;
  term: string | null;
  channel: string | null;
  content_post_id: string | null;
  fbclid: string | null;
}

export const TOUCH_ORIGIN_LABELS: Record<string, string> = {
  dm: "Mensaje directo",
  comment: "Comentario",
  booking: "Reunión agendada",
  form: "Respuesta de un formulario",
  manual: "Cargado a mano",
  import: "Importación",
  webhook: "Webhook",
  link_click: "Clic en un link medido",
  whatsapp_group: "Grupo de WhatsApp",
};

export const TOUCH_CHANNEL_LABELS: Record<string, string> = {
  organic: "orgánico",
  paid: "pago (publicidad)",
  referral: "referido (otra web o un afiliado)",
  direct: "directo",
};

export interface ExplainedTouch {
  cuando: string;
  como_llego: string;
  fuente: string;
  medio: string | null;
  campana_utm: string | null;
  contenido_utm: string | null;
  termino_utm: string | null;
  canal: string | null;
  pieza_de_contenido: boolean;
  trae_id_de_clic_de_facebook: boolean;
  anuncio: {
    estado: string;
    vinculo: string | null;
    como_se_vinculo: string | null;
    motivos: string[];
    para_revisar: boolean;
  };
}

export interface AttributionExplanation {
  total_toques: number;
  /** Se muestran los más recientes primero; si hay más que el tope, se avisa. */
  mostrados: number;
  primer_toque: ExplainedTouch | null;
  ultimo_toque: ExplainedTouch | null;
  toques: ExplainedTouch[];
  nota: string;
}

function formatWhen(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function explainTouch(touch: ExplainTouchRow, names: MetaNames, timeZone: string): ExplainedTouch {
  const link = metaLinkFromTouch(touch, names);
  return {
    cuando: formatWhen(touch.occurred_at, timeZone),
    como_llego: TOUCH_ORIGIN_LABELS[touch.origin] ?? touch.origin,
    fuente: touch.source,
    medio: touch.medium,
    campana_utm: touch.campaign,
    contenido_utm: touch.content_label,
    termino_utm: touch.term,
    canal: touch.channel ? (TOUCH_CHANNEL_LABELS[touch.channel] ?? touch.channel) : null,
    pieza_de_contenido: !!touch.content_post_id,
    trae_id_de_clic_de_facebook: !!touch.fbclid,
    anuncio: {
      estado: link.status === "none" ? "No trae datos de un anuncio" : link.statusLabel,
      vinculo: metaLinkLine(link) || null,
      como_se_vinculo: link.method ?? (link.status === "manual" ? "a mano" : null),
      motivos: link.reasons,
      para_revisar: link.status === "matched" && isReviewMethod(touch.meta_match_method),
    },
  };
}

/**
 * `touches` en cualquier orden. El primer toque es el más viejo (por fecha y, si empatan, por id, como la base) y el
 * último, el más reciente. Se devuelven hasta `limit` toques, del más reciente al más viejo.
 */
export function explainAttribution(touches: readonly ExplainTouchRow[], names: MetaNames, timeZone: string, limit = 15): AttributionExplanation {
  const sorted = [...touches].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at) || a.id.localeCompare(b.id));
  if (sorted.length === 0) {
    return {
      total_toques: 0,
      mostrados: 0,
      primer_toque: null,
      ultimo_toque: null,
      toques: [],
      nota: "Este contacto no tiene toques: el sistema no sabe de dónde llegó. Pasa, por ejemplo, con un contacto cargado a mano sin origen o con uno anterior a que se registraran los toques.",
    };
  }
  const recent = sorted.slice(-limit).reverse();
  return {
    total_toques: sorted.length,
    mostrados: recent.length,
    primer_toque: explainTouch(sorted[0], names, timeZone),
    ultimo_toque: explainTouch(sorted[sorted.length - 1], names, timeZone),
    toques: recent.map((t) => explainTouch(t, names, timeZone)),
    nota:
      "El primer toque es el crédito de quien trajo al contacto; el último es lo más reciente. Para explicar las reglas (por qué se vinculó así o por qué no), consultá el capítulo «Atribución» o «Anuncios y campañas de Meta» del manual.",
  };
}
