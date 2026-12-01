"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, ExternalLink, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { attributionFromParams, parseCookieHeader, sanitizeAttribution } from "@/lib/attribution/collect";
import { effectiveAttribution, preferEmbeddedEntryUrl, preferEmbeddedReferrer } from "@/lib/attribution/merge";
import { cookieEnv, storedFromEffective } from "@/lib/attribution/browser";
import { parseStored } from "@/lib/attribution/store";
import { decodeAttr } from "@/lib/attribution/embed-attr";
import { hiddenValues, prefillFromParams } from "@/lib/forms/prefill";
import { answerToText } from "@/lib/forms/responses";
import { validateSubmission } from "@/lib/forms/submission-schema";
import { visibleFieldKeys } from "@/lib/forms/visibility";
import {
  answersForSubmit,
  buildPayload,
  buildSubmitFormData,
  checkClientFiles,
  describeFailure,
  submitLabelOf,
  toFormFields,
  type PublicFormData,
} from "@/lib/forms/public-client";
import { countryFromTimezone } from "@/lib/scheduling/phone-countries";
import { submitOriginFields } from "@/lib/forms/site-submit";
import { useEmbedBridge } from "@/components/scheduling/booker/use-embed-bridge";
import { formSubmittedPayload } from "@/lib/embed/events";
import { FIELD_RENDERERS } from "./fields/registry";
import { ContractReader, ContractSigning } from "./contract-block";
import { ContractCopyButton } from "./contract-copy-button";
import { LeavingScreen } from "./leaving-screen";
import { isLeaveUrl, leaveTo } from "@/lib/forms/leave-page";
import { canSign } from "@/lib/forms/contract/signature-input";
import { contractDate, contractValues, renderContractTemplate, type ContractLinkContext } from "@/lib/forms/contract/variables";
import { brandName } from "@/lib/brand";
import { clampStep, firstStepWithError, shouldAutoAdvance, stepError, stepKeys } from "@/lib/forms/steps";
import { welcomeLabelOf } from "@/lib/forms/presentation";
import { answersToStore, clearFormSession, hasResumableAnswers, readFormSession, writeFormSession, type KeyValueStore } from "@/lib/forms/partial-session";
import { usePartialSave, type PartialSnapshot } from "./use-partial-save";
import { ResumeNotice, StepNav, StepProgress, WelcomeScreen } from "./steps-view";

/**
 * El formulario público (F9). Se usa igual en `/f/[slug]`, dentro de un embed y
 * dentro de una página del sitio (`mode`). El navegador valida para dar
 * feedback rápido con LA MISMA función que el servidor; el servidor vuelve a
 * validar todo, siempre.
 */

export type FormMode = "public_page" | "embed" | "site";

export interface RenderedSuccess {
  mode: "message" | "redirect";
  title?: string;
  body?: string;
  button?: { label: string; url: string };
  url?: string;
  /** Con `redirect`: si lleva a un evento de la agenda (cambia el texto de «Te estamos llevando…»). */
  target?: "event" | "url";
  eventName?: string;
  /** Solo un contrato con "Descargar contrato": la copia firmada (link de 24 h). */
  download?: { url: string };
}

export interface PublicFormProps {
  form: PublicFormData;
  /** Parámetros de la URL de la página (el servidor los pasa: así el prellenado es el mismo en servidor y navegador). */
  params: Record<string, string>;
  mode: FormMode;
  /** Valores fijados por el código (`<Formulario prefill>`): ganan sobre la URL. */
  explicitPrefill?: Record<string, string | number>;
  /** Vista previa del editor: se ve igual pero no envía. */
  preview?: boolean;
  /**
   * Solo con `preview`: al "enviar" valida igual que un envío de verdad y, en vez de mandar nada, muestra la
   * pantalla final que devuelve esta función (plano formularios-ui, F8). Sin ella la vista previa se ve igual pero
   * el boton no hace nada, como siempre.
   */
  onPreviewSubmit?: (answers: Record<string, string>) => RenderedSuccess;
  /** Solo en modo `site`: la ruta de la página. */
  sitePath?: string;
  /** Link firmado por contacto (`?c=`), ya verificado o no: el servidor lo vuelve a verificar. */
  linkToken?: string;
  /**
   * Solo un contrato en modo Contrato con un link firmado válido: los datos del contacto y la venta para mostrar las
   * variables en el paso 2. Es solo para MOSTRAR: el texto que se guarda lo arma el servidor.
   */
  contractContext?: ContractLinkContext | null;
  className?: string;
}

const DRAFT_KEY = (slug: string) => `ssa-form-draft:${slug}`;
const SID_KEY = "ssa-form-sid";

function newUuid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/[x]/g, () => Math.floor(Math.random() * 16).toString(16));
}

function getSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SID_KEY);
    if (existing) return existing;
    const created = newUuid();
    window.sessionStorage.setItem(SID_KEY, created);
    return created;
  } catch {
    return newUuid();
  }
}

/** `localStorage`, o nada si el navegador lo bloquea (modo privado, permisos). */
function browserStore(): KeyValueStore | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

type Phase = "welcome" | "questions" | "final";

/** Lo que espera una opción elegida antes de pasar sola a la siguiente: lo justo para que se vea marcada. */
const AUTO_ADVANCE_MS = 250;

function sendBeacon(slug: string, kind: "view" | "start", sid: string, origin: FormMode) {
  // Un error acá no se le muestra a nadie.
  try {
    void fetch(`/api/public/forms/${encodeURIComponent(slug)}/beacon`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, sid, origin }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // nada
  }
}

export function PublicForm({ form, params, mode, explicitPrefill, preview = false, onPreviewSubmit, sitePath, linkToken, contractContext, className }: PublicFormProps) {
  const fields = useMemo(() => toFormFields(form.fields), [form.fields]);
  const prefill = useMemo(() => prefillFromParams(fields, params, { explicit: explicitPrefill }), [fields, params, explicitPrefill]);

  const initialAnswers = useCallback(() => ({ ...hiddenValues(fields, params), ...prefill.values }), [fields, params, prefill.values]);
  const [answers, setAnswers] = useState<Record<string, unknown>>(initialAnswers);

  // «Una pregunta por pantalla» (00541): la fase (inicio, preguntas, el contrato al final) y la pregunta a la vista.
  const stepsMode = form.design?.layout === "steps";
  const welcomeOn = stepsMode && form.design?.welcome?.enabled !== false;
  const [phase, setPhase] = useState<Phase>(welcomeOn ? "welcome" : "questions");
  const [stepIndex, setStepIndex] = useState(0);
  const [resumed, setResumed] = useState(false);
  // La visita de las respuestas parciales: la misma al volver a abrir el link (sale de `localStorage`).
  const partialSid = useRef<string>("");
  const touched = useRef(false);
  const lastFieldKey = useRef<string | undefined>(undefined);
  const navigated = useRef(false);
  const hiddenKeys = useMemo(() => new Set(fields.filter((f) => f.type === "hidden").map((f) => f.key)), [fields]);
  const [files, setFiles] = useState<Record<string, File[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<RenderedSuccess | null>(null);
  const [alreadyAnswered, setAlreadyAnswered] = useState(false);
  const [changed, setChanged] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  // Contrato: la casilla de aceptación y la firma dibujada.
  const [accepted, setAccepted] = useState(false);
  const [signature, setSignature] = useState<{ dataUrl: string | null; strokes: number }>({ dataUrl: null, strokes: 0 });
  const isContract = form.type === "contract";
  const contractReady = !isContract || canSign({ accepted, signatureRequired: form.signature_required, drawn: !!signature.dataUrl });
  // Modo Contrato: paso 1, los datos; paso 2, el contrato con esos datos y la firma.
  const contractMode = isContract && form.contract?.mode === "contract";
  const [step, setStep] = useState<1 | 2>(1);

  const idempotencyKey = useRef<string>(newUuid());
  const sid = useRef<string | null>(null);
  const started = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  // En un iframe avisa el alto (mismo protocolo que la Agenda) y, al llevar a otra página, le pide a la web que lo
  // contiene que cambie entera.
  // `fitContent`: el recuadro mide lo justo y también achica (una pregunta por pantalla cambia de alto en cada paso).
  const bridge = useEmbedBridge(mode === "embed", undefined, { fitContent: true });
  const [leaving, setLeaving] = useState<RenderedSuccess | null>(null);
  const inIframe = typeof window !== "undefined" && window.self !== window.top;

  // Vista, y el borrador que quedó si el formulario cambió mientras se completaba.
  useEffect(() => {
    sid.current = getSessionId();
    if (!preview) sendBeacon(form.slug, "view", sid.current, mode);
    // Retomar (00541): lo que esta persona ya había respondido en este navegador. Lo fijado por el link o el código
    // (bloqueado) no se pisa. La vista previa nunca guarda ni retoma.
    const stored = preview ? null : readFormSession(browserStore(), form.slug, Date.now());
    partialSid.current = stored?.sid ?? newUuid();
    if (stored && hasResumableAnswers(stored)) {
      const restored: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(stored.answers)) if (!prefill.locked.has(key)) restored[key] = value;
      setAnswers((prev) => ({ ...prev, ...restored }));
      setStepIndex(stored.stepIndex);
      if (stored.started) setPhase("questions");
      setResumed(true);
      touched.current = true;
    }
    try {
      const saved = window.sessionStorage.getItem(DRAFT_KEY(form.slug));
      if (saved) {
        window.sessionStorage.removeItem(DRAFT_KEY(form.slug));
        const parsed: unknown = JSON.parse(saved);
        if (parsed && typeof parsed === "object") setAnswers((prev) => ({ ...prev, ...(parsed as Record<string, unknown>) }));
      }
    } catch {
      // sessionStorage bloqueado: se sigue sin borrador.
    }
    // Solo al montar: la sesión guardada se lee una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.slug, preview, mode]);

  const onInteract = useCallback(() => {
    if (started.current || preview) return;
    started.current = true;
    if (sid.current) sendBeacon(form.slug, "start", sid.current, mode);
  }, [form.slug, preview, mode]);

  const setValue = useCallback((key: string, value: unknown) => {
    touched.current = true;
    lastFieldKey.current = key;
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const setFieldFiles = useCallback((key: string, list: File[]) => {
    setFiles((prev) => ({ ...prev, [key]: list }));
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const visible = useMemo(() => new Set(visibleFieldKeys(fields, answers as never)), [fields, answers]);
  const keys = useMemo(() => stepKeys(fields, visible, prefill.hiddenByPrefill), [fields, visible, prefill.hiddenByPrefill]);
  const idx = clampStep(stepIndex, keys.length);

  /**
   * La atribución EFECTIVA de este envío (F6, F29): si la URL trae UTM, un id de clic o de
   * anuncio, esa visita es un toque nuevo y gana; si no, vale el último guardado (la cookie
   * `ssa_attr` en las páginas propias; en un embed, lo que mandó el script de la web que lo
   * contiene en `attr`). El servidor la vuelve a sanear: no se confía.
   */
  const collectAttribution = useCallback((): Record<string, unknown> => {
    try {
      const parentUrl = mode === "embed" ? params.referrer : undefined;
      const current = attributionFromParams(params, {
        referrer: parentUrl ?? document.referrer,
        landing: parentUrl ?? window.location.href,
        pageUrl: parentUrl ?? window.location.href,
        cookies: parseCookieHeader(document.cookie),
      });
      if (mode === "embed") {
        const fromEmbed = sanitizeAttribution(decodeAttr(params.attr));
        return preferEmbeddedReferrer(preferEmbeddedEntryUrl(effectiveAttribution(current, storedFromEffective(fromEmbed)), fromEmbed), fromEmbed);
      }
      // Las páginas propias: la cookie `ssa_attr`; la URL actual manda si trae un toque nuevo.
      return effectiveAttribution(current, parseStored(cookieEnv(document, window.location).readStored()));
    } catch {
      return {};
    }
  }, [params, mode]);

  // ── Respuestas parciales (00541) ──────────────────────────────────────────
  const { update: updatePartial, flush: flushPartial, stop: stopPartial } = usePartialSave({
    slug: form.slug,
    enabled: !preview,
    buildBody: (snapshot: PartialSnapshot) => {
      const origin = submitOriginFields(mode, sitePath);
      return {
        session_id: partialSid.current,
        ...(form.version_id && form.version_id !== "preview" ? { version_id: form.version_id } : {}),
        answers: snapshot.answers,
        ...(snapshot.lastFieldKey ? { last_field_key: snapshot.lastFieldKey } : {}),
        ...(snapshot.stepIndex !== undefined ? { step_index: snapshot.stepIndex } : {}),
        ...(snapshot.seenFields?.length ? { seen_fields: snapshot.seenFields } : {}),
        honeypot,
        attribution: collectAttribution(),
        client_meta: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, locale: navigator.language },
        origin: origin.origin,
        ...(origin.site_path ? { site_path: origin.site_path } : {}),
      };
    },
  });

  // Las preguntas que la persona VIO (abandono por pregunta): en pasos, la que se muestra; en una página, la que
  // aparece en pantalla al bajar. Se guardan para mandarlas con el guardado parcial.
  const [seenFields, setSeenFields] = useState<string[]>([]);
  const markSeen = useCallback((key: string) => {
    setSeenFields((prev) => (prev.includes(key) ? prev : [...prev, key]));
  }, []);
  const currentStepKey = stepsMode && phase === "questions" ? keys[idx] : undefined;
  const keysSignature = keys.join("|");
  useEffect(() => {
    if (currentStepKey) markSeen(currentStepKey);
  }, [currentStepKey, markSeen]);
  useEffect(() => {
    if (preview || stepsMode || typeof IntersectionObserver === "undefined" || !formRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const key = (entry.target as HTMLElement).dataset.field;
          if (entry.isIntersecting && key) markSeen(key);
        }
      },
      { threshold: 0.5 },
    );
    formRef.current.querySelectorAll<HTMLElement>("[data-field]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
    // Se vuelve a mirar cuando cambian las preguntas visibles (una condición puede mostrar una nueva).
  }, [preview, stepsMode, keysSignature, markSeen]);

  // Cada cambio: se agenda el guardado en el servidor (respuestas y preguntas vistas) y, recién después de que la
  // persona tocó algo, se guarda en este navegador para retomar.
  useEffect(() => {
    if (preview || !partialSid.current) return;
    if (!touched.current && seenFields.length === 0) return;
    if (touched.current) {
      writeFormSession(browserStore(), form.slug, {
        sid: partialSid.current,
        versionId: form.version_id,
        answers: answersToStore(answers, hiddenKeys),
        stepIndex: idx,
        started: phase !== "welcome",
        savedAt: Date.now(),
      });
    }
    updatePartial({
      answers: touched.current ? answersForSubmit(fields, answers) : {},
      seenFields,
      lastFieldKey: lastFieldKey.current,
      stepIndex: stepsMode ? idx : undefined,
    });
  }, [answers, idx, phase, preview, form.slug, form.version_id, hiddenKeys, fields, stepsMode, updatePartial, seenFields]);

  /** «Empezar de nuevo»: se borra lo de este navegador y arranca una visita nueva (la anterior queda como incompleta). */
  function restart() {
    stopPartial();
    clearFormSession(browserStore(), form.slug);
    partialSid.current = newUuid();
    touched.current = false;
    lastFieldKey.current = undefined;
    setAnswers(initialAnswers());
    setFiles({});
    setErrors({});
    setGlobalError(null);
    setStepIndex(0);
    setPhase(welcomeOn ? "welcome" : "questions");
    setResumed(false);
    setSeenFields([]);
  }

  /** Ir a otra pregunta: guarda lo de la anterior en el momento. */
  function goToStep(next: number) {
    flushPartial();
    navigated.current = true;
    setGlobalError(null);
    setStepIndex(clampStep(next, keys.length));
    setPhase("questions");
  }

  // Al cambiar de pregunta, el foco va a la nueva (teclado y lectores de pantalla). Dentro de un embed no se hace scroll
  // desde el iframe (podría mover la página de golpe): se le avisa a la página con `form:step` y ella sube hasta el
  // recuadro solo si quedó fuera de la pantalla. Fuera de un embed, solo se mueve si el formulario no se ve.
  const emitStep = bridge.emit;
  useEffect(() => {
    if (!stepsMode || !navigated.current) return;
    window.requestAnimationFrame(() => {
      const box = formRef.current?.querySelector<HTMLElement>("[data-step-field]");
      const target = box?.querySelector<HTMLElement>("input:not([type=hidden]), textarea, select, button");
      target?.focus({ preventScroll: true });
      if (mode === "embed") emitStep("form:step", { form: form.slug });
      else formRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    // `emitStep` cambia en cada render (el puente se arma de nuevo): no es una razón para volver a correr.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, phase, stepsMode, mode, form.slug]);

  /** Valida las preguntas (lo mismo que el servidor); marca los errores y lleva a la primera. */
  function fieldsAreValid(timezone: string): boolean {
    const fileCounts = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.length]));
    const result = validateSubmission(fields, answersForSubmit(fields, answers), {
      defaultCountry: countryFromTimezone(timezone) ?? null,
      fileCounts,
    });
    const nextErrors: Record<string, string> = { ...result.errors };
    for (const field of fields) {
      if (field.type !== "file" || !visible.has(field.key)) continue;
      const problem = checkClientFiles(field, files[field.key] ?? []);
      if (problem) nextErrors[field.key] = problem;
    }
    if (Object.keys(nextErrors).length === 0) return true;
    setErrors(nextErrors);
    if (stepsMode) {
      // Una pregunta por pantalla: se vuelve a la primera que tiene un error.
      const firstStep = firstStepWithError(keys, nextErrors);
      if (firstStep >= 0) {
        navigated.current = true;
        setStepIndex(firstStep);
        setPhase("questions");
      }
      return false;
    }
    const first = fields.find((f) => nextErrors[f.key]);
    window.requestAnimationFrame(() => {
      if (first) formRef.current?.querySelector<HTMLElement>(`[data-field="${first.key}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
    return false;
  }

  /** El contrato con los datos de la persona, para MOSTRAR en el paso 2 (el que se guarda lo arma el servidor). */
  const renderedContract = useMemo(() => {
    if (!contractMode || !form.contract?.text) return form.contract?.text ?? "";
    const texts: Record<string, string> = {};
    for (const [key, value] of Object.entries(answersForSubmit(fields, answers))) texts[key] = answerToText(value);
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return renderContractTemplate(form.contract.text, contractValues({ answers: texts, link: contractContext, businessName: form.business_name ?? brandName(), date: contractDate(new Date(), timeZone) }));
  }, [contractMode, form.contract?.text, form.business_name, fields, answers, contractContext]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setGlobalError(null);

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    // Una pregunta por pantalla: «Siguiente» (o Enter) valida SOLO la pregunta a la vista y pasa a la próxima. La
    // última envía (o, en un contrato, lleva al texto para firmar).
    if (stepsMode && phase !== "final" && keys.length > 0) {
      const key = keys[idx];
      const field = fields.find((f) => f.key === key);
      const fileCounts = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.length]));
      const problem = stepError(fields, answersForSubmit(fields, answers), key, {
        defaultCountry: countryFromTimezone(timezone) ?? null,
        fileCounts,
        fileProblem: field?.type === "file" ? checkClientFiles(field, files[key] ?? []) : null,
      });
      if (problem) {
        setErrors((prev) => ({ ...prev, [key]: problem }));
        return;
      }
      onInteract();
      if (idx < keys.length - 1) {
        goToStep(idx + 1);
        return;
      }
      if (isContract) {
        if (!fieldsAreValid(timezone)) return;
        flushPartial();
        navigated.current = true;
        setPhase("final");
        return;
      }
    }

    // Una vista previa sin pantalla final se recorre, pero no envía.
    if (preview && !onPreviewSubmit) return;
    if (!fieldsAreValid(timezone)) {
      if (contractMode) setStep(1);
      return;
    }
    // Modo Contrato, paso 1: los datos están bien, se pasa a ver el contrato.
    if (!stepsMode && contractMode && step === 1) {
      setStep(2);
      onInteract();
      window.requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
      return;
    }
    if (isContract && !contractReady) {
      setGlobalError(!accepted ? "Tenés que aceptar el contrato para poder firmarlo." : "Falta tu firma. Dibujala en el recuadro.");
      return;
    }
    if (preview && onPreviewSubmit) {
      // Vista previa: no se manda nada. Se muestra la pantalla final con lo que se respondio en la prueba.
      const texts: Record<string, string> = {};
      for (const [key, value] of Object.entries(answersForSubmit(fields, answers))) texts[key] = answerToText(value);
      const result = onPreviewSubmit(texts);
      if (result.mode === "redirect" && result.url) setLeaving(result);
      else setDone(result);
      return;
    }
    setSubmitting(true);
    try {
      const payload = buildPayload({
        idempotencyKey: idempotencyKey.current,
        versionId: form.version_id,
        answers: answersForSubmit(fields, answers),
        honeypot,
        attribution: collectAttribution(),
        timezone,
        locale: navigator.language,
        screen: `${window.screen.width}x${window.screen.height}`,
        origin: submitOriginFields(mode, sitePath).origin,
        sitePath: submitOriginFields(mode, sitePath).site_path,
        linkToken,
        ...(isContract ? { accepted, signature: signature.dataUrl ?? undefined, signatureStrokes: signature.strokes } : {}),
        ...(partialSid.current ? { partialSessionId: partialSid.current } : {}),
      });
      const response = await fetch(`/api/public/forms/${encodeURIComponent(form.slug)}/submit`, {
        method: "POST",
        body: buildSubmitFormData(payload, files),
      });
      const body: unknown = await response.json().catch(() => null);

      if (response.ok && body && typeof body === "object" && (body as { ok?: boolean }).ok) {
        // Enviado: no hay nada para retomar ni para seguir guardando.
        stopPartial();
        clearFormSession(browserStore(), form.slug);
        const success = (body as { success?: RenderedSuccess }).success;
        const leaveUrl = success?.mode === "redirect" && isLeaveUrl(success.url) ? success.url : null;
        const continues = leaveUrl !== null;
        // Le avisa a la web que lo contiene que se envió (para su Pixel). Va ANTES de `form:navigate`: la web lo
        // escucha y recién después cambia de página. Nunca lleva respuestas.
        if (mode === "embed") bridge.emit("form:submitted", formSubmittedPayload(form.slug, continues, (body as { meta_event_id?: unknown }).meta_event_id));
        if (success && leaveUrl) {
          // «Te estamos llevando…» y el salto en la misma pestaña (o la página entera, dentro de un iframe).
          setLeaving(success);
          leaveTo(leaveUrl, {
            inIframe,
            emitNavigate: (url) => bridge.emit("form:navigate", { url }),
            assignTop: (url) => {
              window.top!.location.href = url;
            },
            assignSelf: (url) => window.location.assign(url),
          });
          return;
        }
        setDone(success ?? { mode: "message", title: "¡Gracias!", body: "Recibimos tu respuesta." });
        return;
      }

      const failure = describeFailure(response.status, body);
      if (failure.kind === "fields") {
        setErrors(failure.fields);
        setGlobalError(failure.message);
        // Un dato mal escrito se corrige en el paso 1.
        if (contractMode && Object.keys(failure.fields).length > 0) setStep(1);
        if (stepsMode) {
          const firstStep = firstStepWithError(keys, failure.fields);
          if (firstStep >= 0) {
            navigated.current = true;
            setStepIndex(firstStep);
            setPhase("questions");
          }
        }
      } else if (failure.kind === "already_answered") {
        setAlreadyAnswered(true);
      } else if (failure.kind === "form_changed") {
        try {
          window.sessionStorage.setItem(DRAFT_KEY(form.slug), JSON.stringify(answersForSubmit(fields, answers)));
        } catch {
          // sin sessionStorage no se conserva el borrador
        }
        setChanged(true);
      } else {
        setGlobalError(failure.message);
      }
    } catch {
      setGlobalError("No pudimos enviar tu respuesta. Revisá tu conexión e intentá de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  const wrapper = cn("mx-auto w-full max-w-[640px]", className);

  if (alreadyAnswered) {
    return (
      <div className={cn(wrapper, "py-10 text-center")}>
        <CheckCircle2 className="mx-auto h-12 w-12 text-green-500" aria-hidden="true" />
        <h2 className="mt-3 text-xl font-semibold">Ya respondiste, ¡gracias!</h2>
      </div>
    );
  }

  if (changed) {
    return (
      <div className={cn(wrapper, "py-10 text-center")}>
        <h2 className="text-lg font-semibold">El formulario cambió</h2>
        <p className="mt-1 text-sm text-muted-foreground">Recargá la página: tus respuestas se conservan.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">
          Recargar
        </button>
      </div>
    );
  }

  if (leaving?.url) {
    return (
      <div className={wrapper}>
        <LeavingScreen url={leaving.url} target={leaving.target} eventName={leaving.eventName} inIframe={inIframe} preview={preview} onBack={() => setLeaving(null)} />
      </div>
    );
  }

  if (done) {
    return (
      <div className={cn(wrapper, "space-y-4 py-10 text-center")}>
        <CheckCircle2 className="mx-auto h-16 w-16 text-green-500" aria-hidden="true" />
        {done.title && <h2 className="text-2xl font-bold">{done.title}</h2>}
        {done.body && <p className="whitespace-pre-line text-sm text-muted-foreground">{done.body}</p>}
        {done.button && (
          <a
            href={done.button.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            {done.button.label}
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
        {done.download && <ContractCopyButton url={done.download.url} />}
        {preview && (
          <div>
            <button type="button" onClick={() => setDone(null)} className="text-sm font-medium text-primary-ink hover:underline">
              Volver al formulario
            </button>
          </div>
        )}
      </div>
    );
  }

  const design = form.design ?? {};

  const honeypotField = (
    // Campo trampa: una persona no lo ve ni lo llena; un bot sí.
    <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
      <label>
        Sitio web
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
      </label>
    </div>
  );
  const previewNotice = preview && !onPreviewSubmit && (
    <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
      Vista previa: así lo ve quien responde. Acá no se envía nada.
    </p>
  );
  const errorLine = globalError && (
    <div role="alert" className="text-center text-sm text-destructive">
      {globalError}
    </div>
  );

  // ── Una pregunta por pantalla (00541) ─────────────────────────────────────
  if (stepsMode) {
    if (phase === "welcome") {
      return (
        <div className={wrapper}>
          {previewNotice}
          <WelcomeScreen
            title={design.title}
            intro={design.intro}
            imageUrl={design.welcome?.imageUrl}
            buttonLabel={welcomeLabelOf({ buttonLabel: design.welcome?.buttonLabel ?? "" })}
            autoFocus={mode !== "embed"}
            onStart={() => {
              onInteract();
              touched.current = true;
              navigated.current = true;
              setPhase("questions");
            }}
          />
        </div>
      );
    }

    const currentKey = keys[idx];
    const current = fields.find((f) => f.key === currentKey);
    const Renderer = current ? FIELD_RENDERERS[current.type] : null;
    const onLastQuestion = idx >= keys.length - 1;
    const total = keys.length + (isContract ? 1 : 0);

    return (
      <form ref={formRef} onSubmit={handleSubmit} onBlur={flushPartial} noValidate className={cn(wrapper, "space-y-6")}>
        {previewNotice}
        {resumed && <ResumeNotice onRestart={restart} />}
        {/* Sin pantalla de inicio, el título y la intro van arriba de la PRIMERA pregunta (después, solo la barra). */}
        {!welcomeOn && phase === "questions" && idx === 0 && (design.title || design.intro) && (
          <header className="space-y-2">
            {design.title && <h1 className="text-2xl font-bold">{design.title}</h1>}
            {design.intro && <p className="whitespace-pre-line text-sm text-muted-foreground">{design.intro}</p>}
          </header>
        )}
        <StepProgress index={phase === "final" ? keys.length : idx} total={Math.max(total, 1)} title={!welcomeOn && idx === 0 && phase === "questions" ? undefined : design.title} />

        {phase === "final" && isContract && form.contract ? (
          <>
            <ContractReader title={form.contract.title} text={contractMode ? renderedContract : form.contract.text ?? ""} />
            <ContractSigning
              businessSigner={contractMode ? form.contract.business_signer ?? null : null}
              acceptLabel={form.contract.accept_label || "Leí y acepto el contrato"}
              signatureRequired={form.signature_required}
              accepted={accepted}
              onAccepted={(value) => {
                setAccepted(value);
                onInteract();
              }}
              onSignature={(dataUrl, strokes) => {
                setSignature({ dataUrl, strokes });
                onInteract();
              }}
              disabled={submitting}
            />
          </>
        ) : (
          current &&
          Renderer && (
            <div key={current.key} data-field={current.key} data-step-field className="min-h-[8rem]">
              <Renderer
                field={current}
                value={answers[current.key]}
                onChange={(value) => {
                  const previous = answers[current.key];
                  setValue(current.key, value);
                  // Una opción, estrellas o NPS pasan solos a la siguiente (nunca en la última: enviar es a propósito).
                  if (!onLastQuestion && shouldAutoAdvance(current, previous, value)) {
                    window.setTimeout(() => formRef.current?.requestSubmit(), AUTO_ADVANCE_MS);
                  }
                }}
                error={errors[current.key]}
                locked={prefill.locked.has(current.key)}
                files={files[current.key]}
                onFiles={(list) => setFieldFiles(current.key, list)}
                onInteract={onInteract}
              />
            </div>
          )
        )}

        {honeypotField}
        {errorLine}

        <StepNav
          canGoBack={phase === "final" ? keys.length > 0 : idx > 0}
          onBack={() => (phase === "final" ? goToStep(keys.length - 1) : goToStep(idx - 1))}
          nextLabel={phase === "final" || (onLastQuestion && !isContract) ? submitLabelOf(design, form.type) : "Siguiente"}
          isSubmit={phase === "final" || (onLastQuestion && !isContract)}
          submitting={submitting}
          disabled={((phase === "final" || (onLastQuestion && !isContract)) && preview && !onPreviewSubmit) || (phase === "final" && isContract && !contractReady)}
        />
      </form>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} onBlur={flushPartial} noValidate className={cn(wrapper, "space-y-6")}>
      {resumed && <ResumeNotice onRestart={restart} />}
      {(design.title || design.intro) && (
        <header className="space-y-2">
          {design.title && <h1 className="text-2xl font-bold">{design.title}</h1>}
          {design.intro && <p className="whitespace-pre-line text-sm text-muted-foreground">{design.intro}</p>}
        </header>
      )}

      {preview && !onPreviewSubmit && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          Vista previa: así lo ve quien responde. Acá no se envía nada.
        </p>
      )}

      {isContract && form.contract && !contractMode && <ContractReader title={form.contract.title} text={form.contract.text ?? ""} />}

      {contractMode && <ContractSteps step={step} />}

      {contractMode && step === 2 && (
        <>
          <button type="button" onClick={() => setStep(1)} disabled={submitting} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Volver a mis datos
          </button>
          <ContractReader title={form.contract?.title} text={renderedContract} />
        </>
      )}

      <div className={cn("space-y-5", contractMode && step === 2 && "hidden")}>
        {fields.map((field) => {
          const Renderer = FIELD_RENDERERS[field.type];
          if (!Renderer || !visible.has(field.key) || prefill.hiddenByPrefill.has(field.key)) return null;
          return (
            <div key={field.key} data-field={field.key}>
              <Renderer
                field={field}
                value={answers[field.key]}
                onChange={(value) => setValue(field.key, value)}
                error={errors[field.key]}
                locked={prefill.locked.has(field.key)}
                files={files[field.key]}
                onFiles={(list) => setFieldFiles(field.key, list)}
                onInteract={onInteract}
              />
            </div>
          );
        })}
      </div>

      {isContract && form.contract && (!contractMode || step === 2) && (
        <ContractSigning
          businessSigner={contractMode ? form.contract.business_signer ?? null : null}
          acceptLabel={form.contract.accept_label || "Leí y acepto el contrato"}
          signatureRequired={form.signature_required}
          accepted={accepted}
          onAccepted={(value) => {
            setAccepted(value);
            onInteract();
          }}
          onSignature={(dataUrl, strokes) => {
            setSignature({ dataUrl, strokes });
            onInteract();
          }}
          disabled={submitting}
        />
      )}

      {/* Campo trampa: una persona no lo ve ni lo llena; un bot sí. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Sitio web
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
        </label>
      </div>

      {globalError && (
        <div role="alert" className="text-center text-sm text-destructive">
          {globalError}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting || (preview && !onPreviewSubmit) || (isContract && (!contractMode || step === 2) && !contractReady)}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Enviando...
          </>
        ) : contractMode && step === 1 ? (
          "Continuar"
        ) : (
          submitLabelOf(design, form.type)
        )}
      </button>
    </form>
  );
}

/** "Paso 1 de 2 · Tus datos" / "Paso 2 de 2 · Revisá y firmá". */
function ContractSteps({ step }: { step: 1 | 2 }) {
  return (
    <ol aria-label="Pasos" className="flex items-center gap-2 text-xs">
      {[
        { n: 1, label: "Tus datos" },
        { n: 2, label: "Revisá y firmá" },
      ].map((s) => (
        <li key={s.n} aria-current={s.n === step ? "step" : undefined} className={cn("flex items-center gap-1.5", s.n === step ? "font-semibold text-foreground" : "text-muted-foreground")}>
          <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[11px]", s.n === step ? "bg-primary text-primary-foreground" : "bg-muted")}>{s.n}</span>
          {s.label}
          {s.n === 1 && <span aria-hidden className="mx-1 h-px w-6 bg-border" />}
        </li>
      ))}
    </ol>
  );
}
