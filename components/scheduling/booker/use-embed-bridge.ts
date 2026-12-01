"use client";

/**
 * El puente entre el booker y la página que lo embebió (F41).
 *
 * Solo hace algo dentro de un iframe. Manda la altura con un
 * `ResizeObserver`, porque el booker cambia de alto al elegir un día o al
 * pasar al formulario, y un iframe de alto fijo deja el formulario cortado.
 */

import { useEffect, useRef } from "react";
import { connectIframeSide, isInsideIframe, parentOriginFromSearch, type IframeSide, type IframeWindow } from "@/lib/embed/iframe-side";
import type { EmbedMessageType } from "@/lib/embed/events";

export interface EmbedBridge {
  emit: (type: EmbedMessageType, payload: unknown) => void;
}

export interface EmbedBridgeOptions {
  /**
   * Medir el CONTENIDO y no la ventana (formularios, 00541). `documentElement.scrollHeight` nunca baja de la altura
   * que ya tiene el iframe: el recuadro crecía pero no achicaba, y un formulario de varios pasos dejaba un hueco en
   * blanco después de una pregunta larga. `body` no tiene alto mínimo, así que su `scrollHeight` sí achica (y cuenta lo
   * que se desborda). La Agenda sigue midiendo como siempre.
   */
  fitContent?: boolean;
}

/** El bloque que marca dónde termina el contenido de verdad (la página de un formulario lo pone en su `<main>`). */
export const EMBED_CONTENT_SELECTOR = "[data-embed-content]";

interface MeasurableDoc {
  documentElement: { scrollHeight: number };
  body: { scrollHeight: number } | null;
  querySelector?(selector: string): { getBoundingClientRect(): { bottom: number } } | null;
  defaultView?: { scrollY: number } | null;
}

/**
 * El alto que se le avisa a la página que contiene el iframe. Puro.
 *
 * Con `fitContent`, hasta dónde termina el bloque marcado (`data-embed-content`). No sirve medir `body`: el marco de
 * la página del formulario tiene alto mínimo de pantalla (`min-h-dvh`), y dentro de un iframe «la pantalla» es el
 * propio iframe, así que el recuadro nunca podía achicarse. Sin bloque marcado, `body`; sin `fitContent`, lo de siempre.
 */
export function embedHeight(doc: MeasurableDoc, fitContent: boolean): number {
  if (fitContent) {
    const root = doc.querySelector?.(EMBED_CONTENT_SELECTOR);
    if (root) return Math.ceil(root.getBoundingClientRect().bottom + (doc.defaultView?.scrollY ?? 0));
    if (doc.body) return doc.body.scrollHeight;
  }
  return doc.documentElement.scrollHeight;
}

export function useEmbedBridge(enabled: boolean, onUi?: (ui: { theme?: string; brandColor?: string }) => void, options: EmbedBridgeOptions = {}): EmbedBridge {
  const fitContent = options.fitContent === true;
  const side = useRef<IframeSide | null>(null);
  const uiRef = useRef(onUi);
  // En un efecto y no durante el render: tocar un ref mientras se renderiza es
  // un error para React 19 (y rompe `npm run lint`). El efecto corre despues de
  // cada render, asi que la referencia sigue siendo la ultima que llego.
  useEffect(() => {
    uiRef.current = onUi;
  }, [onUi]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    if (!isInsideIframe({ self: window.self, top: window.top })) return;

    const connection = connectIframeSide({
      window: window as unknown as IframeWindow,
      parentOrigin: parentOriginFromSearch(window.location.search),
      onUi: (ui) => uiRef.current?.(ui),
    });
    side.current = connection;
    connection.ready();
    connection.emit("agenda:bookerReady", {});

    const send = () => connection.sendHeight(embedHeight(document, fitContent));
    const observer = new ResizeObserver(send);
    observer.observe(document.documentElement);
    if (fitContent) {
      observer.observe(document.body);
      const root = document.querySelector(EMBED_CONTENT_SELECTOR);
      if (root) observer.observe(root);
    }
    send();

    return () => {
      observer.disconnect();
      connection.stop();
      side.current = null;
    };
  }, [enabled, fitContent]);

  return {
    emit: (type, payload) => side.current?.emit(type, payload),
  };
}
