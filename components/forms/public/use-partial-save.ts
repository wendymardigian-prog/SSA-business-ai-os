"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * El guardado parcial del formulario público (00541). Manda lo respondido hasta ahora a
 * `/api/public/forms/<slug>/partial`:
 *   - enseguida, cuando la persona sale de un campo o cambia de paso (`flush`);
 *   - 1,5 s después del último cambio, para lo que no tiene «salir» (un clic en una opción);
 *   - al ocultar o cerrar la pestaña, con `keepalive` (llega aunque la página se cierre).
 * También manda las preguntas que la persona VIO, para el abandono por pregunta. Solo manda si algo cambió desde el
 * último envío que salió bien. Un fallo de red o del servidor reintenta a los 2, 5 y
 * 15 segundos; un 4xx no (el pedido está mal o el formulario cambió). Nunca le muestra nada a la persona.
 */

const DEBOUNCE_MS = 1500;
const RETRY_MS = [2000, 5000, 15000];

export interface PartialSnapshot {
  answers: Record<string, unknown>;
  /** Las preguntas que la persona vio (abandono por pregunta). */
  seenFields?: string[];
  lastFieldKey?: string;
  stepIndex?: number;
}

export function usePartialSave(options: {
  slug: string;
  enabled: boolean;
  /** El cuerpo del pedido, armado en el momento (la atribución se calcula al mandar). */
  buildBody: (snapshot: PartialSnapshot) => Record<string, unknown>;
}) {
  const { slug, enabled, buildBody } = options;
  const latest = useRef<PartialSnapshot | null>(null);
  const lastSent = useRef<string>("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retry = useRef(0);
  const sending = useRef(false);
  const buildRef = useRef(buildBody);
  buildRef.current = buildBody;

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const send = useCallback(
    async (keepalive = false) => {
      clearTimer();
      const snapshot = latest.current;
      if (!enabled || !snapshot) return;
      const seen = snapshot.seenFields ?? [];
      if (Object.keys(snapshot.answers).length === 0 && seen.length === 0) return;
      const fingerprint = JSON.stringify([snapshot.answers, seen]);
      if (fingerprint === lastSent.current) return;
      if (sending.current && !keepalive) {
        timer.current = setTimeout(() => void send(), 300);
        return;
      }
      sending.current = true;
      try {
        const response = await fetch(`/api/public/forms/${encodeURIComponent(slug)}/partial`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildRef.current(snapshot)),
          keepalive,
        });
        if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 429)) {
          // Guardado, o un pedido que no tiene sentido reintentar.
          lastSent.current = fingerprint;
          retry.current = 0;
        } else {
          throw new Error("retry");
        }
      } catch {
        if (keepalive) return;
        const wait = RETRY_MS[retry.current];
        if (wait !== undefined) {
          retry.current += 1;
          timer.current = setTimeout(() => void send(), wait);
        }
      } finally {
        sending.current = false;
      }
    },
    [enabled, slug],
  );

  /** Lo último respondido; se manda solo al rato si nadie llama a `flush`. */
  const update = useCallback(
    (snapshot: PartialSnapshot) => {
      latest.current = snapshot;
      if (!enabled) return;
      clearTimer();
      timer.current = setTimeout(() => void send(), DEBOUNCE_MS);
    },
    [enabled, send],
  );

  /** Mandar ya (salir de un campo, cambiar de paso). */
  const flush = useCallback(() => void send(), [send]);

  /** Después de enviar el formulario: no se manda nada más. */
  const stop = useCallback(() => {
    clearTimer();
    latest.current = null;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const onHide = () => {
      if (document.visibilityState === "hidden") void send(true);
    };
    const onPageHide = () => void send(true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      clearTimer();
    };
  }, [enabled, send]);

  return { update, flush, stop };
}
