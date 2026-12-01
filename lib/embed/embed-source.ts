// Adaptado de Cal.diy (https://github.com/calcom/cal.diy), MIT License, Copyright (c) 2020-present Cal.com, Inc.
/**
 * Fuente del script del embed (F39, F41, F58). Adaptado de
 * `packages/embeds/embed-core/src/embed.ts` y `sdk-action-manager.ts`,
 * reducido a lo que pide el plano: `init`, `inline`, `floatingButton`,
 * popup por `data-agenda-link`, `ui`, `on`/`off` y `preload`. Sin
 * pre-renderizado, sin namespaces anidados en el iframe, sin CSS inyectado
 * más allá de estilos inline.
 *
 * El build compila `entry.ts` a `public/embed/embed.js`
 * (`scripts/build-embed.mjs`). Para poder testearlo en Node, el runtime recibe
 * `window` y `document` con una interfaz mínima (`EmbedWindow`,
 * `EmbedDocument`) que el DOM real cumple.
 */
import { buildEmbedIframeUrl, isFormLink, parentAttributionFromSearch, parentUtmFromSearch, type EmbedConfig, type FormEmbedExtras, type ParentUtm } from "./url";
import { attributionFromParams, parseCookieHeader } from "@/lib/attribution/collect";
import { encodeAttr } from "@/lib/attribution/embed-attr";
import { pageAttribution, trackVisit, type TrackEnv } from "@/lib/attribution/browser";
import { STORE_KEY } from "@/lib/attribution/store";
import { ATTRIBUTION_KEYS } from "@/lib/attribution/keys";
import { parseEmbedMessage, isTrustedOrigin, isEmbedEventName, embedMessage, navigateTarget, type EmbedEventName } from "./events";
import { createLoadWatchdog, parseFallbackAttr, renderFallback, LOAD_TIMEOUT_MS, type FallbackElement } from "./fallback";
import type { FallbackPayload } from "@/lib/scheduling/booker/unavailable-defaults";

export type Instruction = [string, ...unknown[]];
export type Queue = Instruction[];

export interface AgendaGlobal {
  (...args: unknown[]): void;
  q: Queue;
  ns: Record<string, AgendaGlobal>;
  loaded?: boolean;
  instance?: EmbedRuntime;
}

export interface EmbedElement extends FallbackElement {
  id?: string;
  src?: string;
  className?: string;
  dataset?: Record<string, string | undefined>;
  getAttribute(name: string): string | null;
  remove(): void;
  addEventListener?(type: string, cb: (ev: { key?: string; target?: unknown; preventDefault?: () => void }) => void): void;
  contentWindow?: { postMessage(message: unknown, targetOrigin: string): void } | null;
  closest?(selector: string): EmbedElement | null;
  /** Dónde está en la pantalla (para `form:step`). Opcional: los entornos de prueba no lo tienen. */
  getBoundingClientRect?(): { top: number };
}

export interface EmbedDocument {
  /** `document.cookie`: lo lee el embed de un formulario para pasar `_fbp`, `_fbc` y `_ga` (el iframe no las ve). */
  cookie?: string;
  /** `document.referrer`: de dónde llegó la persona a la web que contiene el embed. */
  referrer?: string;
  createElement(tag: string): EmbedElement;
  querySelector(selector: string): EmbedElement | null;
  body: EmbedElement;
  head: EmbedElement;
  addEventListener(type: string, cb: (ev: { target?: unknown; preventDefault?: () => void; key?: string }) => void): void;
}

/** ¿El recuadro muestra un formulario (`/f/<slug>`) y no la Agenda? */
export function isFormUrl(url: string): boolean {
  return /\/f\/[a-z0-9-]{3,60}(?:[?#]|$)/.test(url);
}

/** El alto del recuadro de un formulario: lo que mide su contenido, pero nunca menos que el mínimo del contenedor. */
export function formFrameHeight(contentHeight: number, containerMin: number): number {
  return Math.max(Math.ceil(contentHeight), Math.max(0, Math.floor(containerMin) || 0));
}

/** El alto mínimo (en px) que la web le dio al contenedor del recuadro. 0 si no se puede saber. Nunca lanza. */
export function containerMinHeight(container: EmbedElement, win: Pick<EmbedWindow, "getComputedStyle">): number {
  try {
    const computed = win.getComputedStyle?.(container)?.minHeight;
    const inline = (container.style as Record<string, string> | undefined)?.minHeight;
    const value = Number.parseFloat(String(computed ?? inline ?? ""));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

/** Margen que se deja arriba del recuadro al subir hasta él (`form:step`). */
export const FORM_STEP_TOP_MARGIN = 16;

/** Sube la página hasta el recuadro solo si su parte de arriba quedó fuera de la pantalla. Nunca lanza. */
export function scrollFrameIntoView(iframe: Pick<EmbedElement, "getBoundingClientRect">, win: Pick<EmbedWindow, "scrollBy">): boolean {
  try {
    const top = iframe.getBoundingClientRect?.().top;
    if (typeof top !== "number" || !Number.isFinite(top) || top >= 0 || !win.scrollBy) return false;
    win.scrollBy({ top: top - FORM_STEP_TOP_MARGIN, behavior: "smooth" });
    return true;
  } catch {
    return false;
  }
}

/** Lo que espera `form:navigate` cuando la web escucha `form:submitted`: le alcanza al Pixel para salir. */
export const FORM_NAVIGATE_GRACE_MS = 400;

export interface MessageEventLike {
  origin: string;
  data: unknown;
  source?: unknown;
}

export interface EmbedWindow {
  addEventListener(type: string, cb: (ev: MessageEventLike) => void): void;
  setTimeout(cb: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  location: { href: string; search: string; hostname?: string; assign?(url: string): void };
  /** Para el alto de un formulario: el mínimo que la web le dio al contenedor. Opcional en las pruebas. */
  getComputedStyle?(el: EmbedElement): { minHeight?: string } | null;
  /** Para `form:step`: subir hasta el recuadro. Opcional: los entornos de prueba no lo tienen. */
  scrollBy?(options: { top: number; behavior?: "smooth" | "auto" }): void;
  /** El `localStorage` de la web que contiene el script: ahí se guarda la atribución (`ssa_attr`). Puede lanzar o faltar. */
  localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  Agenda?: AgendaGlobal;
}

export interface RuntimeEnv {
  window: EmbedWindow;
  document: EmbedDocument;
}

type Listener = (payload: unknown) => void;

interface UiConfig {
  theme?: "light" | "dark" | "auto";
  brandColor?: string | null;
  hideEventTypeDetails?: boolean;
  layout?: "month_view";
}

interface Frame {
  iframe: EmbedElement;
  container: EmbedElement;
  fallback: FallbackPayload;
  openUrl: string;
  watchdog: ReturnType<typeof createLoadWatchdog>;
}

export const FLOATING_BUTTON_ID = "agenda-floating-button";
export const MODAL_ID = "agenda-modal";

function style(el: EmbedElement, styles: Record<string, string>) {
  const s = el.style as Record<string, string>;
  for (const [k, v] of Object.entries(styles)) s[k] = v;
}

/** El entorno de seguimiento de la web que contiene el script (F29): la atribución persiste en SU `localStorage`. */
export function trackEnvOf(env: RuntimeEnv): TrackEnv {
  const loc = env.window.location;
  let hostname = loc.hostname ?? "";
  if (!hostname) {
    try {
      hostname = new URL(loc.href).hostname;
    } catch {
      hostname = "";
    }
  }
  return {
    href: loc.href,
    search: loc.search,
    hostname,
    referrer: env.document.referrer ?? "",
    cookieHeader: env.document.cookie ?? "",
    readStored: () => env.window.localStorage?.getItem(STORE_KEY) ?? null,
    writeStored: (text) => {
      env.window.localStorage?.setItem(STORE_KEY, text);
    },
  };
}

/** Anota la visita de la página que contiene el script. NUNCA lanza (localStorage puede estar bloqueado). */
export function trackEmbedVisit(env: RuntimeEnv): void {
  try {
    trackVisit(trackEnvOf(env));
  } catch {
    // Sin almacenamiento, el formulario sigue funcionando con la URL actual.
  }
}

export class EmbedRuntime {
  readonly namespace: string;
  private origin: string | null = null;
  private ui: UiConfig = {};
  private listeners = new Map<EmbedEventName, Set<Listener>>();
  private frames = new Map<EmbedElement, Frame>();
  private parentUtm: ParentUtm;
  private modalRoot: EmbedElement | null = null;
  private inlineContainer: EmbedElement | null = null;

  constructor(
    private env: RuntimeEnv,
    namespace = "",
  ) {
    this.namespace = namespace;
    this.parentUtm = parentUtmFromSearch(env.window.location.search);
    env.window.addEventListener("message", (ev) => this.onMessage(ev));
  }

  // --- cola de instrucciones -------------------------------------------------

  processQueue(queue: Queue): void {
    for (const instruction of queue) this.processInstruction(instruction);
    queue.splice(0);
    // Las instrucciones que lleguen después se ejecutan al toque.
    queue.push = ((instruction: Instruction) => {
      this.processInstruction(instruction);
      return 0;
    }) as Queue["push"];
  }

  processInstruction(instruction: Instruction | ArrayLike<unknown>): void {
    const [method, ...args] = Array.from(instruction as ArrayLike<unknown>) as Instruction;
    const api = this.api[method as keyof typeof this.api];
    if (typeof api !== "function") {
      console.error(`[Agenda embed] instrucción desconocida: ${String(method)}`);
      return;
    }
    try {
      (api as (...a: unknown[]) => void).call(this, ...args);
    } catch (e) {
      console.error(`[Agenda embed] no se pudo ejecutar ${String(method)}`, e);
    }
  }

  private api = {
    init: (config: { origin?: string } = {}) => this.init(config),
    initNamespace: (_ns: string) => undefined,
    inline: (arg: { elementOrSelector: string | EmbedElement; calLink: string; config?: EmbedConfig }) => this.inline(arg),
    floatingButton: (arg: FloatingButtonArgs) => this.floatingButton(arg),
    modal: (arg: { calLink: string; config?: EmbedConfig; fallback?: FallbackPayload }) => this.openModal(arg.calLink, arg.config, arg.fallback),
    ui: (cfg: UiConfig) => this.setUi(cfg),
    on: (arg: { action: EmbedEventName; callback: Listener }) => this.on(arg.action, arg.callback),
    off: (arg: { action: EmbedEventName; callback: Listener }) => this.off(arg.action, arg.callback),
    preload: (arg: { calLink: string }) => this.preload(arg.calLink),
  };

  // --- API pública -----------------------------------------------------------

  init(config: { origin?: string } = {}): void {
    if (config.origin) this.origin = config.origin.replace(/\/$/, "");
    this.bindPopupLinks();
  }

  getOrigin(): string {
    if (!this.origin) throw new Error('Agenda("init", {origin}) tiene que llamarse antes');
    return this.origin;
  }

  inline({ elementOrSelector, calLink, config }: { elementOrSelector: string | EmbedElement; calLink: string; config?: EmbedConfig }): void {
    const container = typeof elementOrSelector === "string" ? this.env.document.querySelector(elementOrSelector) : elementOrSelector;
    if (!container) throw new Error(`No se encontró el elemento ${String(elementOrSelector)}`);
    if (this.inlineContainer === container) return; // no duplicar
    this.inlineContainer = container;
    const fallback = parseFallbackAttr(container.getAttribute("data-agenda-fallback"));
    const iframe = this.createIframe(calLink, { ...this.uiAsConfig(), ...config }, container, fallback);
    style(iframe, { width: "100%", height: "100%", minHeight: "480px", border: "0" });
    container.appendChild(iframe);
  }

  floatingButton(args: FloatingButtonArgs): void {
    const doc = this.env.document;
    const btn = doc.createElement("button");
    btn.id = FLOATING_BUTTON_ID;
    btn.setAttribute("type", "button");
    btn.setAttribute("data-agenda-link", args.calLink);
    btn.textContent = args.buttonText || "Agendar una llamada";
    style(btn, {
      position: "fixed",
      bottom: "24px",
      [args.buttonPosition === "bottom-left" ? "left" : "right"]: "24px",
      zIndex: "9999",
      background: args.buttonColor || "#111827",
      color: args.buttonTextColor || "#ffffff",
      border: "0",
      borderRadius: "999px",
      padding: "14px 20px",
      fontSize: "15px",
      fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
      boxShadow: "0 8px 24px rgba(0,0,0,0.2)",
      cursor: "pointer",
    });
    if (args.fallback) btn.setAttribute("data-agenda-fallback", JSON.stringify(args.fallback));
    if (args.config) btn.setAttribute("data-agenda-config", JSON.stringify(args.config));
    doc.body.appendChild(btn);
  }

  setUi(cfg: UiConfig): void {
    this.ui = { ...this.ui, ...cfg };
    for (const frame of this.frames.values()) this.postToFrame(frame, embedMessage("agenda:ui", this.ui, this.namespace));
  }

  on(action: EmbedEventName, callback: Listener): void {
    if (!isEmbedEventName(action)) throw new Error(`Evento desconocido: ${String(action)}`);
    (this.listeners.get(action) ?? this.listeners.set(action, new Set()).get(action)!).add(callback);
  }

  off(action: EmbedEventName, callback: Listener): void {
    this.listeners.get(action)?.delete(callback);
  }

  preload(calLink: string): void {
    const link = this.env.document.createElement("link");
    link.setAttribute("rel", "prefetch");
    link.setAttribute("href", buildEmbedIframeUrl(calLink, this.uiAsConfig(), this.parentUtm, this.getOrigin()));
    this.env.document.head.appendChild(link);
  }

  openModal(calLink: string, config: EmbedConfig = {}, fallback?: FallbackPayload): void {
    this.closeModal();
    const doc = this.env.document;
    const overlay = doc.createElement("div");
    overlay.id = MODAL_ID;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    style(overlay, {
      position: "fixed",
      inset: "0",
      zIndex: "10000",
      background: "rgba(0,0,0,0.6)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "16px",
    });

    const box = doc.createElement("div");
    style(box, { position: "relative", width: "100%", maxWidth: "1080px", height: "min(92vh, 760px)", background: "transparent" });
    box.setAttribute("data-agenda-fallback", JSON.stringify(fallback ?? parseFallbackAttr(null)));

    const close = doc.createElement("button");
    close.setAttribute("type", "button");
    close.setAttribute("aria-label", "Cerrar");
    close.textContent = "×";
    style(close, { position: "absolute", top: "-12px", right: "-12px", width: "36px", height: "36px", borderRadius: "999px", border: "0", background: "#111827", color: "#fff", fontSize: "20px", cursor: "pointer", zIndex: "1" });
    close.addEventListener?.("click", () => this.closeModal());

    const iframe = this.createIframe(calLink, { ...this.uiAsConfig(), ...config }, box, fallback ?? parseFallbackAttr(null));
    style(iframe, { width: "100%", height: "100%", border: "0", borderRadius: "12px", background: "transparent" });

    box.appendChild(close);
    box.appendChild(iframe);
    overlay.appendChild(box);
    overlay.addEventListener?.("click", (ev) => {
      if (ev.target === overlay) this.closeModal();
    });
    doc.body.appendChild(overlay);
    this.modalRoot = overlay;
  }

  closeModal(): void {
    if (!this.modalRoot) return;
    for (const [iframe, frame] of this.frames) {
      if (frame.container !== this.modalRoot && frame.container.closest?.(`#${MODAL_ID}`) === null) continue;
      frame.watchdog.cancel();
      this.frames.delete(iframe);
    }
    this.modalRoot.remove();
    this.modalRoot = null;
  }

  // --- internos ----------------------------------------------------------------

  private uiAsConfig(): EmbedConfig {
    return {
      theme: this.ui.theme,
      color: this.ui.brandColor,
      hideEventTypeDetails: this.ui.hideEventTypeDetails,
      layout: this.ui.layout,
      referrer: this.env.window.location.href,
    };
  }

  /**
   * Lo que un FORMULARIO necesita de la pagina que lo embebe: sus parametros (para
   * prellenar), la atribucion de su URL y las cookies de los anuncios, que son de
   * ese dominio y el iframe no puede leer. Va en un solo parametro `attr` y el
   * servidor lo vuelve a sanear: no se confia.
   */
  private formExtras(): FormEmbedExtras {
    const search = this.env.window.location.search;
    const params = new URLSearchParams(search);
    const hostParams: Record<string, string> = {};
    params.forEach((value, key) => {
      if (!(key in hostParams)) hostParams[key] = value;
    });
    return {
      hostParams,
      parentAttribution: parentAttributionFromSearch(search),
      attr: this.attrParam(),
    };
  }

  /**
   * La atribución EFECTIVA de la página que embebe (la de su URL si trae un toque nuevo; si
   * no, la última guardada en su `localStorage`), con las cookies de los anuncios y la
   * primera visita. Si no entra en el tope, se suelta primero la URL de entrada completa
   * (la página madre igual la manda cortada en `referrer`), después la primera visita y
   * por último las páginas: las UTM y los ids de clic no se pierden.
   */
  private attrParam(): string | null {
    let effective: Record<string, unknown>;
    try {
      effective = pageAttribution(trackEnvOf(this.env));
    } catch {
      effective = attributionFromParams({}, { cookies: parseCookieHeader(this.env.document.cookie) });
    }
    // Solo vale la pena mandarlo si trae atribución (UTM, ids de clic, cookies, primera visita): las páginas solas ya las conoce el iframe.
    const meaningful = Object.keys(effective).some((key) => ATTRIBUTION_KEYS.includes(key) || key === "first_visit");
    if (!meaningful) return null;
    const attempt = (drop: string[]) => {
      const copy: Record<string, unknown> = { ...effective };
      for (const key of drop) delete copy[key];
      return Object.keys(copy).length > 0 ? encodeAttr(copy) : null;
    };
    return (
      attempt([]) ??
      attempt(["entry_url"]) ??
      attempt(["entry_url", "first_visit"]) ??
      attempt(["entry_url", "first_visit", "referrer_url", "landing_page", "page_url"])
    );
  }

  private createIframe(calLink: string, config: EmbedConfig, container: EmbedElement, fallback: FallbackPayload): EmbedElement {
    const origin = this.getOrigin();
    // La agenda tambien recibe `attr` (la atribucion efectiva de la web anfitriona); el formulario, ademas, sus parametros.
    const url = buildEmbedIframeUrl(calLink, config, this.parentUtm, origin, isFormLink(calLink) ? this.formExtras() : { attr: this.attrParam() });
    const iframe = this.env.document.createElement("iframe");
    iframe.src = url;
    iframe.setAttribute("title", "Agenda");
    iframe.setAttribute("allow", "clipboard-write");
    iframe.setAttribute("loading", "eager");
    if (this.namespace) iframe.setAttribute("name", `agenda-embed=${this.namespace}`);

    const openUrl = url.replace(/([?&])embed=1&?/, "$1").replace(/[?&]$/, "");
    const watchdog = createLoadWatchdog({
      timeoutMs: LOAD_TIMEOUT_MS,
      timers: { setTimeout: (cb, ms) => this.env.window.setTimeout(cb, ms), clearTimeout: (h) => this.env.window.clearTimeout(h) },
      onTimeout: () => this.showFallback(iframe),
    });
    const frame: Frame = { iframe, container, fallback, openUrl, watchdog };
    this.frames.set(iframe, frame);
    iframe.addEventListener?.("error", () => watchdog.fail());
    watchdog.start();
    return iframe;
  }

  private showFallback(iframe: EmbedElement): void {
    const frame = this.frames.get(iframe);
    if (!frame) return;
    this.frames.delete(iframe);
    iframe.remove();
    renderFallback(frame.container, frame.fallback, this.env.document, {
      theme: this.ui.theme === "dark" ? "dark" : "light",
      color: this.ui.brandColor ?? null,
      openUrl: frame.openUrl,
      onRetry: () => {
        frame.container.textContent = "";
        const again = this.createIframe(this.calLinkFromUrl(frame.openUrl), this.uiAsConfig(), frame.container, frame.fallback);
        style(again, { width: "100%", height: "100%", minHeight: "480px", border: "0" });
        frame.container.appendChild(again);
      },
    });
  }

  private calLinkFromUrl(url: string): string {
    const form = /\/f\/([a-z0-9-]{3,60})(?:[?#]|$)/.exec(url);
    if (form) return `f/${form[1]}`;
    const m = /\/calendario\/([a-z0-9-]+\/[a-z0-9-]+)/.exec(url);
    return m ? m[1] : "";
  }

  private postToFrame(frame: Frame, message: unknown): void {
    frame.iframe.contentWindow?.postMessage(message, this.getOrigin());
  }

  private onMessage(ev: MessageEventLike): void {
    if (!this.origin || !isTrustedOrigin(ev.origin, this.origin)) return;
    const msg = parseEmbedMessage(ev.data);
    if (!msg || msg.namespace !== this.namespace) return;

    const frame = [...this.frames.values()].find((f) => f.iframe.contentWindow === ev.source) ?? [...this.frames.values()][0];

    if (msg.type === "agenda:loaded") {
      frame?.watchdog.loaded();
      if (frame) this.postToFrame(frame, embedMessage("agenda:ui", this.ui, this.namespace));
      return;
    }
    if (msg.type === "agenda:height") {
      const h = typeof msg.payload === "number" ? msg.payload : Number((msg.payload as { height?: number })?.height);
      if (frame && Number.isFinite(h) && h > 0 && frame.container === this.inlineContainer) {
        // Un formulario avisa el alto de su contenido (también para achicar): el recuadro llena al menos el alto mínimo
        // que la web le dio a su contenedor (así la tarjeta no cambia de tamaño en cada paso ni queda una franja vacía)
        // y crece si una pregunta no entra. La Agenda conserva lo de siempre.
        if (isFormUrl(frame.openUrl)) {
          style(frame.iframe, { height: `${formFrameHeight(h, containerMinHeight(frame.container, this.env.window))}px`, minHeight: "0" });
        } else {
          style(frame.iframe, { height: `${Math.ceil(h)}px` });
        }
      }
      return;
    }
    if (msg.type === "agenda:ui") return;
    if (msg.type === "form:step") {
      // Un formulario de varios pasos cambió de pregunta: si la parte de arriba del recuadro quedó fuera de la
      // pantalla (pasa en el celular, después de una pregunta larga), se sube hasta ahí. Si se ve, no se mueve nada.
      if (frame && frame.container === this.inlineContainer) scrollFrameIntoView(frame.iframe, this.env.window);
      return;
    }
    if (msg.type === "form:navigate") {
      // Un formulario insertado que lleva a otra página cambia la página ENTERA, no solo el recuadro.
      const url = navigateTarget(msg.payload);
      if (!url) return;
      const go = () => {
        const loc = this.env.window.location;
        if (typeof loc.assign === "function") loc.assign(url);
        else loc.href = url;
      };
      // Si la web escucha `form:submitted` (su Pixel, por ejemplo), le da un instante para que su pedido salga antes
      // de cambiar de página. Sin nadie escuchando, se va en el acto, como siempre.
      if ((this.listeners.get("form:submitted")?.size ?? 0) > 0) this.env.window.setTimeout(go, FORM_NAVIGATE_GRACE_MS);
      else go();
      return;
    }
    for (const cb of this.listeners.get(msg.type) ?? []) {
      try {
        cb(msg.payload);
      } catch (e) {
        console.error("[Agenda embed] error en un listener", e);
      }
    }
  }

  private popupBound = false;

  private bindPopupLinks(): void {
    if (this.popupBound) return;
    this.popupBound = true;
    this.env.document.addEventListener("click", (ev) => {
      const target = ev.target as EmbedElement | null | undefined;
      const el = target?.closest?.("[data-agenda-link]") ?? (target?.getAttribute?.("data-agenda-link") ? target : null);
      if (!el) return;
      const calLink = el.getAttribute("data-agenda-link");
      if (!calLink) return;
      ev.preventDefault?.();
      let config: EmbedConfig = {};
      try {
        config = JSON.parse(el.getAttribute("data-agenda-config") || "{}") as EmbedConfig;
      } catch {
        config = {};
      }
      this.openModal(calLink, config, parseFallbackAttr(el.getAttribute("data-agenda-fallback")));
    });
    this.env.document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") this.closeModal();
    });
  }
}

export interface FloatingButtonArgs {
  calLink: string;
  buttonText?: string;
  buttonColor?: string | null;
  buttonTextColor?: string | null;
  buttonPosition?: "bottom-right" | "bottom-left";
  config?: EmbedConfig;
  fallback?: FallbackPayload;
}

/**
 * Arranque del script: toma `window.Agenda` (creado por el snippet), procesa
 * la cola por defecto y la de cada namespace. Idempotente.
 */
export function bootstrap(env: RuntimeEnv): EmbedRuntime | null {
  // La atribución de la web que contiene el script se anota SIEMPRE (también en modo "solo seguimiento").
  trackEmbedVisit(env);
  const global = env.window.Agenda;
  if (!global) return null;
  if (global.instance) return global.instance;
  global.q = global.q || [];
  global.ns = global.ns || {};
  const runtime = new EmbedRuntime(env, "");
  global.instance = runtime;
  runtime.processQueue(global.q);
  for (const [ns, api] of Object.entries(global.ns)) {
    if (api.instance) continue;
    const r = new EmbedRuntime(env, ns);
    api.instance = r;
    r.processQueue(api.q || []);
  }
  global.loaded = true;
  return runtime;
}
