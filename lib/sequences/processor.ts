import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/server";
import { deliverAsset } from "@/lib/response-assets/deliver";
import { sendChannelMessage, recordSend } from "@/lib/flow-engine/send";
import { interpolateVariables } from "@/lib/flow-engine/interpolate";
import { newNonce, wrapVariableValues } from "@/lib/agent/untrusted";
import { generateAiReply } from "@/lib/ai/generate-reply";
import { buildSequenceSendContext } from "./send";
import {
  attemptsExhausted,
  computeNextStepAt,
  nextAttemptAt,
  parseSteps,
  stepVariables,
} from "./steps";
import type { Database, SequenceStep } from "@/lib/types/database";
import { aiLanguageStyle } from "@/lib/ai/language-style";
import { canSendEmailTo, type EmailPauseReason } from "@/lib/email/subscription";
import { sequenceStepEmailCategory } from "@/lib/email/categories";
import { loadLanguageStyle } from "@/lib/ai/language-style-load";
import { loadServiceVariables, mergeServiceVariables } from "@/lib/services/variables-load"; // @plantilla-quitar(servicios)

/**
 * El procesador de secuencias. Lo llama el cron cada minuto.
 *
 * Cuatro cosas cambiaron respecto de la version del fork, y las cuatro eran
 * bugs con consecuencias visibles para el lead:
 *
 * 1. Las inscripciones se reclaman con claim_sequence_enrollments (migracion
 *    00042). Antes era un select suelto: dos corridas solapadas leian las
 *    mismas filas y el mismo DM salia dos veces.
 * 2. Se manda por sendChannelMessage, la misma puerta que el motor de flows.
 *    Antes era Zernio hardcodeado: sin tope horario, sin WhatsApp y con los
 *    errores crudos.
 * 3. Un envio fallido ya no avanza el paso. Se reintenta con espera creciente
 *    y recien al tercer intento se saltea, para que la secuencia siga viva.
 * 4. Una secuencia pausada pausa sus inscripciones; antes las cancelaba para
 *    siempre, y con el UNIQUE viejo tampoco se podia re-inscribir al contacto.
 */

type Db = SupabaseClient<Database>;
type Enrollment = Database["public"]["Tables"]["sequence_enrollments"]["Row"];

const BATCH_SIZE = 25;

export interface ProcessResult {
  processed: number;
  failed: number;
  paused: number;
  skipped: number;
  total: number;
}

export async function processSequenceSteps(): Promise<ProcessResult> {
  const supabase = (await createServiceClient()) as Db;

  const { data: claimed, error } = await supabase.rpc("claim_sequence_enrollments", {
    p_limit: BATCH_SIZE,
  });

  if (error) {
    console.error("[sequences] no pude reclamar inscripciones:", error.message);
    return { processed: 0, failed: 0, paused: 0, skipped: 0, total: 0 };
  }

  const enrollments = (claimed ?? []) as Enrollment[];
  if (enrollments.length === 0) {
    return { processed: 0, failed: 0, paused: 0, skipped: 0, total: 0 };
  }

  const blocked = await loadBlockedContacts(supabase, enrollments);
  if (!blocked) {
    // Sin saber quien tiene "no contactar", no se manda nada: se sueltan las
    // inscripciones y las toma el proximo tick (antes un error se leia como
    // "nadie esta bloqueado" y la tanda salia igual).
    for (const enrollment of enrollments) await release(supabase, enrollment.id);
    return { processed: 0, failed: 0, paused: 0, skipped: enrollments.length, total: enrollments.length };
  }

  const result: ProcessResult = {
    processed: 0,
    failed: 0,
    paused: 0,
    skipped: 0,
    total: enrollments.length,
  };

  /**
   * Un contacto no recibe dos mensajes de dos secuencias distintas en el mismo
   * minuto (F12).
   *
   * Varias secuencias simultaneas son deliberadas, pero que coincidan en el
   * mismo tick es casualidad del cronograma, no una decision de nadie: la
   * segunda espera al proximo tick. La colision de fondo se avisa aparte (F13).
   */
  const alreadySentTo = new Set<string>();

  for (const enrollment of enrollments) {
    try {
      const blockedReason = blocked.get(enrollment.contact_id);
      if (blockedReason) {
        await pause(supabase, enrollment.id, blockedReason);
        result.paused++;
        continue;
      }

      const lane = `${enrollment.contact_id}:${enrollment.channel_id}`;
      if (alreadySentTo.has(lane)) {
        await reschedule(supabase, enrollment.id, nextAttemptAt(1));
        result.skipped++;
        continue;
      }

      const outcome = await processEnrollment(supabase, enrollment);

      if (outcome === "sent") alreadySentTo.add(lane);
      if (outcome === "paused") result.paused++;
      else if (outcome === "retry") result.failed++;
      else result.processed++;
    } catch (err) {
      console.error(
        `[sequences] error procesando la inscripcion ${enrollment.id}:`,
        err instanceof Error ? err.message : "error desconocido"
      );
      await release(supabase, enrollment.id);
      result.failed++;
    }
  }

  return result;
}

/**
 * Quienes no pueden recibir nada.
 *
 * El opt-out ya pausa las inscripciones al llegar el mensaje, pero entre ese
 * momento y este puede haber una marcada a mano desde la ficha. Es una sola
 * consulta para toda la tanda. Null si la base no contesto: quien llama no
 * procesa la tanda (ante la duda, no se manda).
 */
async function loadBlockedContacts(supabase: Db, enrollments: Enrollment[]): Promise<Map<string, "opt_out" | "known" | "customer"> | null> {
  const ids = [...new Set(enrollments.map((e) => e.contact_id))];
  const { data, error } = await supabase
    .from("contacts")
    .select("id, do_not_contact, deleted_at, is_known, is_customer")
    .in("id", ids);
  if (error) {
    console.error("[sequences] no pude leer los contactos bloqueados; la tanda se reintenta:", error.message);
    return null;
  }

  // Un conocido (00256) tampoco recibe secuencias: se pausa con su propio motivo,
  // que se puede reanudar si se le saca la marca. Un cliente (00268), igual: asi
  // tambien queda frenado cuando la marca vino sola, de un cobro.
  const blocked = new Map<string, "opt_out" | "known" | "customer">();
  for (const c of data ?? []) {
    if (c.do_not_contact || c.deleted_at) blocked.set(c.id, "opt_out");
    else if (c.is_known) blocked.set(c.id, "known");
    else if (c.is_customer) blocked.set(c.id, "customer");
  }
  return blocked;
}

type StepOutcome = "sent" | "advanced" | "paused" | "retry" | "completed";

async function processEnrollment(supabase: Db, enrollment: Enrollment): Promise<StepOutcome> {
  const { data: sequence } = await supabase
    .from("sequences")
    .select("id, workspace_id, status, steps")
    .eq("id", enrollment.sequence_id)
    .maybeSingle();

  if (!sequence) {
    // La secuencia se borro mientras corria. No hay nada que seguir.
    await cancel(supabase, enrollment.id);
    return "paused";
  }

  if (sequence.status !== "active") {
    // Pausada o vuelta a borrador: la inscripcion queda frenada y reanudable,
    // no cancelada.
    await pause(supabase, enrollment.id, "sequence_paused");
    return "paused";
  }

  const steps = parseSteps(sequence.steps);
  const index = enrollment.current_step_index;

  if (index >= steps.length) {
    await complete(supabase, enrollment.id, index);
    return "completed";
  }

  const step = steps[index];

  // Un paso de espera ya cumplio su funcion esperando hasta ahora.
  if (step.type === "delay") {
    await advance(supabase, enrollment.id, steps, index);
    return "advanced";
  }

  // Suscripcion a emails (E2): respaldo antes de cada paso por email. La baja ya pausa las inscripciones en el
  // momento (set_email_status), pero una que entro por otro camino se frena aca: un paso de marketing a quien se dio
  // de baja, rebota o marco spam pausa la inscripcion con el motivo; no se reanuda sola.
  const email = await emailStepGate(supabase, enrollment, sequence.workspace_id, step);
  if (email.action === "pause") {
    await pause(supabase, enrollment.id, email.reason);
    return "paused";
  }
  if (email.action === "retry") {
    await reschedule(supabase, enrollment.id, nextAttemptAt(1));
    return "retry";
  }
  if (email.action === "skip") {
    await supabase.from("sequence_enrollments").update({ last_error: email.message }).eq("id", enrollment.id);
    await advance(supabase, enrollment.id, steps, index);
    return "advanced";
  }

  const delivery = await deliverStep(supabase, enrollment, sequence.workspace_id, step);

  // Hoy no entra en el tope de marketing (o el freno esta puesto): el mismo paso, a esa hora. No es un fallo.
  if (typeof delivery === "object") {
    await reschedule(supabase, enrollment.id, delivery.deferred.toISOString());
    return "retry";
  }

  if (delivery === "email_unsubscribed" || delivery === "email_bounced" || delivery === "email_complained") {
    await pause(supabase, enrollment.id, delivery);
    return "paused";
  }

  if (delivery === "no_conversation") {
    await pause(supabase, enrollment.id, "no_conversation");
    return "paused";
  }

  if (delivery === "unreadable") {
    // FA6: no se reintenta -- reintentar no hace que el mensaje se vuelva
    // legible. Se saltea el paso, igual que cuando se agotan los intentos, y
    // queda anotado en el enrollment (el escalado de la conversacion ya lo
    // dejo needs_human=true, esto es el motivo puntual de ESTE paso).
    await supabase
      .from("sequence_enrollments")
      .update({ last_error: "El asistente no pudo leer el historial para generar este paso" })
      .eq("id", enrollment.id);
    await advance(supabase, enrollment.id, steps, index);
    return "advanced";
  }

  if (delivery === "skipped") {
    // Un recurso que no existe o que el canal no acepta: no mejora con un
    // reintento. Se saltea y el motivo queda en la inscripcion.
    await advance(supabase, enrollment.id, steps, index);
    return "advanced";
  }

  if (delivery === "retry") {
    // El tope horario no es culpa del paso: se reprograma sin gastar intento.
    await reschedule(supabase, enrollment.id, nextAttemptAt(1));
    return "retry";
  }

  if (delivery === "failed") {
    const used = enrollment.attempt_count + 1;
    if (!attemptsExhausted(used)) {
      await supabase
        .from("sequence_enrollments")
        .update({
          attempt_count: used,
          last_error_at: new Date().toISOString(),
          next_step_at: nextAttemptAt(used),
          locked_at: null,
        })
        .eq("id", enrollment.id);
      return "retry";
    }
    // Se agotaron los intentos: se saltea el paso y la secuencia sigue viva.
    // Perder un paso es malo; matar el seguimiento entero es peor.
    console.error(
      `[sequences] paso ${index} salteado tras ${used} intentos en la inscripcion ${enrollment.id}`
    );
    await advance(supabase, enrollment.id, steps, index);
    return "advanced";
  }

  await advance(supabase, enrollment.id, steps, index);
  return "sent";
}

/**
 * `skipped`: el paso no se pudo mandar y no va a poder (un recurso que ya no
 * existe o que el canal no acepta). Se saltea y queda el motivo anotado, como
 * `unreadable`: reintentar no lo arregla.
 */
type DeliveryOutcome =
  | "sent"
  | "failed"
  | "retry"
  | "no_conversation"
  | "unreadable"
  | "skipped"
  | EmailPauseReason
  /** La guardia de entrega (00287): un email de marketing que hoy no entra. El paso queda para `at`, sin gastar intento. */
  | { deferred: Date };

type EmailStepGate =
  | { action: "send" }
  | { action: "pause"; reason: EmailPauseReason }
  | { action: "skip"; message: string }
  | { action: "retry" };

/**
 * Un paso que sale por email: se puede mandar? Solo mira las inscripciones sobre un canal de email (Resend); en
 * WhatsApp o Instagram no hay nada que mirar. "No contactar" ya lo frena `loadBlockedContacts`.
 */
async function emailStepGate(supabase: Db, enrollment: Enrollment, workspaceId: string, step: SequenceStep): Promise<EmailStepGate> {
  const { data: channel } = await supabase.from("channels").select("provider").eq("id", enrollment.channel_id).maybeSingle();
  if ((channel as { provider?: string } | null)?.provider !== "resend") return { action: "send" };

  const { data: contact } = await supabase.from("contacts").select("email").eq("id", enrollment.contact_id).maybeSingle();
  const address = (contact as { email?: string | null } | null)?.email;
  // Sin email en la ficha, responde al ultimo remitente del hilo: la puerta de envio lo mira ahi.
  if (!address) return { action: "send" };

  const category = sequenceStepEmailCategory(step.emailCategory);
  const gate = await canSendEmailTo(supabase, { workspaceId, address, category, contactId: enrollment.contact_id });
  if (gate.ok) return { action: "send" };
  if (gate.reason === "unverifiable") return { action: "retry" };
  if (category === "marketing" && (gate.reason === "not_subscribed" || gate.reason === "unsubscribed" || gate.reason === "bounced" || gate.reason === "complained")) {
    return { action: "pause", reason: `email_${gate.reason}` };
  }
  // Un paso transaccional a una direccion que rebota: se saltea con el motivo (la secuencia sigue).
  return { action: "skip", message: gate.message };
}

async function deliverStep(
  supabase: Db,
  enrollment: Enrollment,
  workspaceId: string,
  step: SequenceStep
): Promise<DeliveryOutcome> {
  const built = await buildSequenceSendContext(supabase, enrollment, workspaceId);
  if (!built.ok) return "no_conversation";
  // La categoria del paso viaja en el contexto: la usan el mensaje, el paso de IA y el recurso.
  const emailCategory = sequenceStepEmailCategory(step.emailCategory);
  const context = { ...built.context, emailCategory };

  const { data: contact } = await supabase
    .from("contacts")
    .select("display_name, email, phone, instagram_username")
    .eq("id", enrollment.contact_id)
    .maybeSingle();

  let variables = stepVariables(contact ?? {});
  // Las del servicio vigente de la persona (`{{service.start}}`, `{{service.owner}}`…), sin ids. Nunca frena el paso.
  const service = await loadServiceVariables(supabase, { workspaceId, contactId: enrollment.contact_id }); // @plantilla-quitar(servicios)
  if (service) variables = mergeServiceVariables(variables, service, "existing-wins", { withIds: false }); // @plantilla-quitar(servicios)

  // El paso "Recurso": un recurso de la banca, por el mismo camino que el nodo
  // de los flows. Lo que el canal no acepta (un archivo por Instagram, un audio
  // por email) se saltea con su motivo en vez de salir roto.
  if (step.type === "asset") {
    const result = await deliverAsset(supabase, { assetId: step.assetId ?? "", caption: step.caption ?? null, context, variables });
    if (result.ok) return "sent";
    if (result.status === "deferred") return { deferred: result.retryAt };

    await supabase.from("sequence_enrollments").update({ last_error: result.reason }).eq("id", enrollment.id);
    if (result.status === "skipped") return "skipped";
    return result.retryable ? "retry" : "failed";
  }

  let text: string;

  if (step.type === "aiMessage") {
    // La consigna es del negocio; el nombre y el @usuario que se interpolan, del contacto: van envueltos como dato.
    const nonce = newNonce();
    const reply = await generateAiReply(supabase, {
      workspaceId,
      conversationId: context.conversationId,
      contactId: enrollment.contact_id,
      channelId: context.channelId,
      provider: step.provider,
      modelId: step.model,
      systemPrompt:
        `Sos quien atiende los mensajes de este negocio. Escribi en ${await loadLanguageStyle(supabase, workspaceId)}, breve y natural, como una persona. No saludes de nuevo si la conversacion ya empezo.`,
      userPrompt: interpolateVariables(step.prompt ?? "", wrapVariableValues(variables, nonce)),
      nonce,
      temperature: step.temperature,
      maxTokens: step.maxTokens,
      contextMessages: step.contextMessages,
      trace: {
        source: "sequence",
        sequenceId: enrollment.sequence_id,
        enrollmentId: enrollment.id,
      },
    });

    if (!reply.ok) {
      if (reply.problem === "unreadable") {
        // FA6: no es un fallo de configuracion, es lo mismo que haria el
        // agente de chat -- generateAiReply ya dejo needs_human=true. No se
        // manda nada y no se reintenta: reintentar no va a hacer que el
        // mensaje se vuelva legible.
        return "unreadable";
      }
      // La key falta, es invalida o el proveedor fallo. El error ya quedo en
      // analytics_events; el paso se reintenta y, si no hay caso, se saltea.
      // La secuencia no muere por un problema de configuracion.
      await supabase
        .from("sequence_enrollments")
        .update({ last_error: reply.message })
        .eq("id", enrollment.id);
      return "failed";
    }

    text = reply.text;
  } else {
    text = interpolateVariables(step.content ?? "", variables);
    if (!text.trim()) {
      // No deberia pasar: la validacion del servidor lo bloquea al guardar.
      // Si igual pasa, se saltea en vez de mandar un mensaje en blanco.
      return "sent";
    }
  }

  const outcome = await sendChannelMessage(supabase, context, { text });
  // La guardia de entrega lo dejo para despues: no queda un mensaje fallido en el hilo.
  if (!outcome.ok && outcome.deferred) return { deferred: outcome.deferred.retryAt };
  await recordSend(supabase, context, outcome.ok ? text : outcome.failure?.message ?? text, outcome);

  if (outcome.ok) return "sent";

  // La puerta de suscripcion lo freno en el envio (una baja que llego entre el chequeo y el envio).
  if (emailCategory === "marketing" && (outcome.skipped === "not_subscribed" || outcome.skipped === "unsubscribed" || outcome.skipped === "bounced" || outcome.skipped === "complained")) {
    return `email_${outcome.skipped}`;
  }

  await supabase
    .from("sequence_enrollments")
    .update({ last_error: outcome.failure?.message ?? "No se pudo enviar el mensaje" })
    .eq("id", enrollment.id);

  return outcome.failure?.kind === "rate_limited" ? "retry" : "failed";
}

// ----------------------------------------------------------------------------
// Transiciones. Todas limpian locked_at: el paso termino, la fila queda libre.
// ----------------------------------------------------------------------------

async function advance(
  supabase: Db,
  enrollmentId: string,
  steps: SequenceStep[],
  currentIndex: number
): Promise<void> {
  const nextIndex = currentIndex + 1;
  const nextStepAt = computeNextStepAt(steps, nextIndex);

  if (nextStepAt === null) {
    await complete(supabase, enrollmentId, nextIndex);
    return;
  }

  await supabase
    .from("sequence_enrollments")
    .update({
      current_step_index: nextIndex,
      next_step_at: nextStepAt,
      attempt_count: 0,
      last_error: null,
      locked_at: null,
    })
    .eq("id", enrollmentId);
}

async function complete(supabase: Db, enrollmentId: string, index: number): Promise<void> {
  await supabase
    .from("sequence_enrollments")
    .update({
      current_step_index: index,
      status: "completed",
      completed_at: new Date().toISOString(),
      next_step_at: null,
      locked_at: null,
    })
    .eq("id", enrollmentId);
}

async function pause(supabase: Db, enrollmentId: string, reason: string): Promise<void> {
  await supabase
    .from("sequence_enrollments")
    .update({
      status: "paused",
      paused_reason: reason,
      paused_at: new Date().toISOString(),
      locked_at: null,
    })
    .eq("id", enrollmentId);
}

async function cancel(supabase: Db, enrollmentId: string): Promise<void> {
  await supabase
    .from("sequence_enrollments")
    .update({ status: "cancelled", next_step_at: null, locked_at: null })
    .eq("id", enrollmentId);
}

async function reschedule(supabase: Db, enrollmentId: string, at: string): Promise<void> {
  await supabase
    .from("sequence_enrollments")
    .update({ next_step_at: at, locked_at: null })
    .eq("id", enrollmentId);
}

/** Suelta el lock sin tocar nada mas, para que el proximo tick lo reintente. */
async function release(supabase: Db, enrollmentId: string): Promise<void> {
  await supabase.from("sequence_enrollments").update({ locked_at: null }).eq("id", enrollmentId);
}
