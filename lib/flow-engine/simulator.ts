/**
 * Client-side flow simulator. Runs a dry-run traversal of flow nodes/edges
 * without any database writes or API calls. Used for the "Test" panel in the
 * flow builder.
 */

import { describeQualifyStep, type QualifyLeadStepData } from "./qualify-lead";
import type { Node, Edge } from "@xyflow/react";
import { pickPath, type BranchNodeData, type FieldValue } from "./condition-eval";
import { BRANCH_ELSE_HANDLE, BRANCH_ELSE_LABEL, pathsOf } from "./branch-paths";
import { resolveWhatsAppTarget } from "./whatsapp-target";
import { pickSplitIndex, splitHandle } from "./nodes/ab-split";
import { fallbackText, needsFallback } from "@/lib/templates/fallback";
import { aliasFor } from "./variable-aliases";
import { SERVICE_ACTION_TYPES, serviceActionDetail, type ServiceActionData, type ServiceActionType } from "./nodes/service-action-detail"; // @plantilla-quitar(servicios)

/** Los mismos alias de salida que el motor (`engine.ts`): las condiciones viejas dibujaban `yes`/`no`. */
const SIM_HANDLE_ALIASES: Record<string, string> = { yes: "true", no: "false" };

// --- Types ---

export interface SimulationStep {
  nodeId: string;
  nodeType: string;
  nodeLabel: string;
  result: SimulationStepResult;
}

export type SimulationStepResult =
  | {
      type: "trigger";
      matched: boolean;
      triggerType: string;
      keywords?: string[];
    }
  | {
      type: "message";
      texts: string[];
      buttons?: { title: string }[];
      quickReplies?: { title: string }[];
    }
  | { type: "condition"; conditions: string[]; result: boolean; path: string }
  /** "Condiciones": por que camino iria (`pathId` es el del camino o `else`) y que paso con cada condicion. */
  | { type: "branch"; pathId: string; pathLabel: string; checks: Array<{ pathId: string; field: string; operator: string; ok: boolean; missing?: boolean }> }
  | { type: "delay"; duration: number; unit: string }
  | { type: "upsert_contact" } // @plantilla-quitar(webhooks)
  | { type: "action"; actionType: string; detail: string }
  | { type: "ai_response"; mode: "skipped" | "generated"; text?: string }
  | { type: "split"; selectedPath: string; weight: number }
  | { type: "smart_delay" }
  | { type: "human_takeover" }
  | { type: "go_to_flow"; flowId: string }
  | { type: "enroll_sequence"; sequenceId: string }
  | { type: "comment_reply"; text: string }
  | { type: "private_reply"; text: string }
  | { type: "subscribe" | "unsubscribe" }
  | { type: "http_request"; method: string; url: string }
  | { type: "error"; message: string }
  | { type: "flow_end" };

export interface SimulationConfig {
  incomingMessage: string;
  mockContact?: {
    tags?: string[];
    customFields?: Record<string, string>;
    isSubscribed?: boolean;
    /** Suscripcion a emails: el estado de email del contacto de prueba. Sin dato, suscripto. */
    emailStatus?: string;
  };
  /**
   * Valores de prueba por ruta de campo (`answer.facturacion`, `booking.status`,
   * `contact.lead_temperature`...) para los nodos "Condiciones". Lo que no este
   * aca ni en el contacto de prueba se ve vacio ("sin dato en la prueba").
   */
  mockValues?: Record<string, FieldValue>;
}

export interface SimulationResult {
  steps: SimulationStep[];
  errors: string[];
  completed: boolean;
}

// --- Helpers ---

/** A quién va el email de «Enviar email», como se lee en el panel de prueba. */
const EMAIL_TO_LABELS: Record<string, string> = {
  contact: "al contacto",
  host: "al anfitrión",
  fixed: "a una dirección fija",
  member: "a la persona del equipo",
  users: "a personas del equipo",
  variable: "a la dirección de una variable",
};

function followPath(variables: Record<string, string>, path: string): unknown {
  let value: unknown = variables;
  for (const key of path.split(".")) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

// Igual que `resolveVariablePath` del motor: primero la ruta tal cual y, si no existe, la del alias «grupo.campo».
function resolvePath(
  variables: Record<string, string>,
  path: string
): unknown {
  const direct = followPath(variables, path);
  if (direct !== undefined) return direct;
  const alias = aliasFor(path);
  return alias ? followPath(variables, alias) : undefined;
}

// Mirrors interpolateVariables in engine.ts (dot paths, JSON for objects,
// literal token when unresolved) so test-mode previews match production.
function interpolate(
  text: string,
  variables: Record<string, string>
): string {
  return text.replace(/\{\{([\w-]+(?:\.[\w-]+)*)(?:\s*\|([^{}]*))?\}\}/g, (token, path: string, fallback?: string) => {
    const value = resolvePath(variables, path);
    if (fallback !== undefined && needsFallback(path, value)) return fallbackText(fallback);
    if (value === null || value === undefined) return token;
    return typeof value === "object" ? JSON.stringify(value) : String(value);
  });
}

function evaluateCondition(
  actual: string | undefined,
  operator: string,
  expected: string
): boolean {
  switch (operator) {
    case "equals":
      return actual === expected;
    case "not_equals":
      return actual !== expected;
    case "contains":
      return actual?.includes(expected) || false;
    case "exists":
      return actual !== undefined && actual !== null && actual !== "";
    case "gt":
      return Number(actual) > Number(expected);
    case "lt":
      return Number(actual) < Number(expected);
    default:
      return false;
  }
}

// --- Simulator ---

export function simulateFlow(
  nodes: Node[],
  edges: Edge[],
  config: SimulationConfig
): SimulationResult {
  const steps: SimulationStep[] = [];
  const errors: string[] = [];
  const variables: Record<string, string> = {
    message: config.incomingMessage,
  };

  // 1. Find trigger node
  const triggerNode = nodes.find((n) => n.type === "trigger");
  if (!triggerNode) {
    errors.push("La automatización no tiene disparador");
    return { steps, errors, completed: false };
  }

  // Simulate trigger matching
  const triggerData = triggerNode.data as Record<string, unknown>;
  const triggerType = (triggerData.triggerType as string) || "keyword";
  // Keywords are stored as { value, matchType } objects by the trigger panel, but
  // older flows / templates may store plain strings. Normalize to strings up front
  // so matching, the result payload, and the error log render real keywords instead
  // of "[object Object]".
  const rawKeywords =
    (triggerData.keywords as Array<string | { value: string }>) || [];
  const keywords = rawKeywords
    .map((k) => (typeof k === "string" ? k : k?.value ?? ""))
    .filter((k) => k.length > 0);
  let triggerMatched = false;

  if (triggerType === "keyword") {
    const msg = config.incomingMessage.toLowerCase();
    triggerMatched =
      keywords.length === 0 ||
      keywords.some((k) => msg.includes(k.toLowerCase()));
  } else if (triggerType === "welcome" || triggerType === "default") {
    triggerMatched = true;
  }

  steps.push({
    nodeId: triggerNode.id,
    nodeType: "trigger",
    nodeLabel: (triggerData.label as string) || "Disparador",
    result: {
      type: "trigger",
      matched: triggerMatched,
      triggerType,
      keywords: keywords.length > 0 ? keywords : undefined,
    },
  });

  if (!triggerMatched) {
    errors.push(
      `El disparador no coincide. Palabras clave: [${keywords.join(", ")}], mensaje: "${config.incomingMessage}"`
    );
    return { steps, errors, completed: false };
  }

  // 2. Follow edges from trigger
  const firstEdge = edges.find((e) => e.source === triggerNode.id);
  if (!firstEdge) {
    errors.push("El disparador no está conectado a ningún paso");
    return { steps, errors, completed: false };
  }

  let currentNodeId: string | undefined = firstEdge.target;
  let stepCount = 0;
  const maxSteps = 50;

  // 3. Traverse
  while (currentNodeId && stepCount < maxSteps) {
    stepCount++;
    const node = nodes.find((n) => n.id === currentNodeId);
    if (!node) {
      errors.push(`No se encontró el paso: ${currentNodeId}`);
      break;
    }

    const data = node.data as Record<string, unknown>;
    const label = (data.label as string) || node.type || "Paso sin nombre";
    let nextHandle: string | undefined;
    // "Condiciones" sigue SOLO la salida que eligio: sin ella el flujo termina, como en el motor.
    let strictHandle = false;
    let shouldPause = false;

    // El lienzo guarda el A/B split como `action` con `actionType: "abSplit"`: se simula como lo que es (antes caia en la
    // accion generica y seguia por cualquier salida, y el Test pasaba un split que en produccion cortaba el flujo).
    const switchType: string = node.type === "action" && data.actionType === "abSplit" ? "abSplit" : (node.type ?? "");

    switch (switchType) {
      case "sendMessage": {
        const messages = (data.messages as Array<{ type?: string; text?: string; imageUrl?: string }>) || [];
        const texts = messages
          .filter((m) => m.text)
          .map((m) => interpolate(m.text!, variables));
        const buttons = (data.buttons as Array<{ title: string }>) || [];
        const quickReplies = (data.quickReplies as Array<{ title: string }>) || [];
        steps.push({
          nodeId: node.id,
          nodeType: "sendMessage",
          nodeLabel: label,
          result: {
            type: "message",
            texts: texts.length > 0 ? texts : ["(mensaje vacío)"],
            buttons: buttons.length > 0 ? buttons : undefined,
            quickReplies: quickReplies.length > 0 ? quickReplies : undefined,
          },
        });
        break;
      }

      case "condition": {
        const conditions = (data.conditions as Array<{
          field: string;
          operator: string;
          value: string;
        }>) || [];
        const logic = (data.logic as string) || "and";

        const results = conditions.map((c) => {
          let fieldValue: string | undefined;

          if (c.field === "platform") {
            fieldValue = "instagram"; // simulated
          } else if (c.field === "is_subscribed") {
            fieldValue = String(config.mockContact?.isSubscribed ?? true);
          } else if (c.field === "email_status") {
            fieldValue = config.mockContact?.emailStatus ?? "subscribed";
          } else if (c.field.startsWith("tag:")) {
            const tagName = c.field.replace("tag:", "");
            fieldValue = String(
              config.mockContact?.tags?.includes(tagName) ?? false
            );
          } else if (c.field === "has_tag") {
            // Simple tag check: value is the tag name
            fieldValue = String(
              config.mockContact?.tags?.includes(c.value) ?? false
            );
          } else if (c.field.startsWith("variable:")) {
            const varName = c.field.replace("variable:", "");
            fieldValue = variables[varName];
          } else {
            fieldValue = config.mockContact?.customFields?.[c.field];
          }

          return evaluateCondition(fieldValue, c.operator, c.value);
        });

        const passed =
          logic === "and" ? results.every(Boolean) : results.some(Boolean);

        steps.push({
          nodeId: node.id,
          nodeType: "condition",
          nodeLabel: label,
          result: {
            type: "condition",
            conditions: conditions.map(
              (c) => `${c.field} ${c.operator} "${c.value}"`
            ),
            result: passed,
            path: passed ? "true" : "false",
          },
        });
        nextHandle = passed ? "true" : "false";
        break;
      }

      // "Condiciones": mismo evaluador que el motor (`pickPath`), con los datos de la prueba.
      case "branch": {
        const paths = pathsOf(data as unknown as Partial<BranchNodeData>);
        const resolve = (field: string): FieldValue => {
          const mock = config.mockValues;
          if (mock && field in mock) return mock[field];
          if (field === "contact.tags") return config.mockContact?.tags ?? [];
          if (field === "platform") return "instagram"; // simulated
          if (field === "is_subscribed") return String(config.mockContact?.isSubscribed ?? true);
          if (field === "email_status") return config.mockContact?.emailStatus ?? "subscribed";
          if (field.startsWith("tag:")) return String(config.mockContact?.tags?.includes(field.slice(4)) ?? false);
          if (field.startsWith("variable:")) return variables[field.slice(9)];
          // Un campo personalizado, o lo que la prueba no sabe: sin dato (vacio).
          return config.mockContact?.customFields?.[field];
        };
        const pick = pickPath(paths, resolve);
        const pathId = pick.path?.id ?? BRANCH_ELSE_HANDLE;
        steps.push({
          nodeId: node.id,
          nodeType: "branch",
          nodeLabel: label,
          result: {
            type: "branch",
            pathId,
            pathLabel: pick.path?.label ?? BRANCH_ELSE_LABEL,
            checks: pick.evaluated.flatMap((e) =>
              e.checks.map((c) => ({ pathId: e.pathId, field: c.field, operator: c.operator, ok: c.ok, ...(c.missing ? { missing: true } : {}) })),
            ),
          },
        });
        nextHandle = pathId;
        strictHandle = true;
        break;
      }

      // @plantilla-desde(webhooks)
      // «Crear o actualizar contacto» (webhooks): la prueba no escribe nada, supone que salió bien.
      // Lo real corre con el envío; «Probar con el ejemplo» (en el panel del paso) muestra el mapeo.
      case "upsert_contact": {
        steps.push({
          nodeId: node.id,
          nodeType: "upsert_contact",
          nodeLabel: label,
          result: { type: "upsert_contact" },
        });
        nextHandle = "ok";
        strictHandle = true;
        break;
      }
      // @plantilla-hasta(webhooks)

      case "delay": {
        const duration = (data.duration as number) || 5;
        const unit = (data.unit as string) || "minutes";
        steps.push({
          nodeId: node.id,
          nodeType: "delay",
          nodeLabel: label,
          result: { type: "delay", duration, unit },
        });
        break;
      }

      case "addTag":
      case "removeTag": {
        const tagName = (data.tagName as string) || "(sin etiqueta)";
        const actionType =
          node.type === "addTag"
            ? "addTag"
            : (data.actionType as string) || switchType;
        steps.push({
          nodeId: node.id,
          nodeType: switchType,
          nodeLabel: label,
          result: {
            type: "action",
            actionType,
            detail:
              actionType === "addTag" || actionType === "add"
                ? `Agrega la etiqueta: ${tagName}`
                : `Quita la etiqueta: ${tagName}`,
          },
        });
        break;
      }

      case "action": {
        const actionType = (data.actionType as string) || "unknown";
        const tagName = (data.tagName as string) || "";
        const fieldSlug = (data.fieldSlug as string) || "";
        const fieldValue = (data.value as string) || "";
        let detail = actionType;
        if (actionType === "addTag") detail = `Agrega la etiqueta: ${tagName}`;
        else if (actionType === "removeTag") detail = `Quita la etiqueta: ${tagName}`;
        else if (actionType === "setCustomField")
          detail = `Guarda ${fieldSlug} = ${fieldValue}`;
        else if ((SERVICE_ACTION_TYPES as readonly string[]).includes(actionType)) detail = serviceActionDetail(actionType as ServiceActionType, data as ServiceActionData); // @plantilla-quitar(servicios)
        steps.push({
          nodeId: node.id,
          nodeType: "action",
          nodeLabel: label,
          result: { type: "action", actionType, detail },
        });
        break;
      }

      case "setCustomField": {
        const slug = (data.fieldSlug as string) || "(sin campo)";
        const value = interpolate((data.value as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "setCustomField",
          nodeLabel: label,
          result: {
            type: "action",
            actionType: "setCustomField",
            detail: `Guarda ${slug} = ${value}`,
          },
        });
        break;
      }

      case "aiResponse": {
        // Placeholder so downstream {{ai_response}} interpolates in the dry run
        variables.ai_response = "[respuesta de la IA]";
        steps.push({
          nodeId: node.id,
          nodeType: "aiResponse",
          nodeLabel: label,
          result: { type: "ai_response", mode: "skipped" },
        });
        break;
      }

      case "abSplit": {
        const paths =
          (data.paths as Array<{ name: string; weight: number }>) || [];
        // La MISMA eleccion que el nodo real (pickSplitIndex) y la misma salida (`split-N`).
        const index = pickSplitIndex(paths);
        if (index !== null) {
          const selected = paths[index];
          steps.push({
            nodeId: node.id,
            nodeType: "abSplit",
            nodeLabel: label,
            result: {
              type: "split",
              selectedPath: selected.name,
              weight: selected.weight,
            },
          });
          nextHandle = splitHandle(index);
          strictHandle = true;
        }
        break;
      }

      case "smartDelay": {
        steps.push({
          nodeId: node.id,
          nodeType: "smartDelay",
          nodeLabel: label,
          result: { type: "smart_delay" },
        });
        shouldPause = true;
        break;
      }

      // Banca de recursos: en la simulación no sale nada, se muestra qué haría.
      case "sendAsset": {
        const name = (data.assetName as string) || (data.assetId ? "un recurso" : "(sin recurso elegido)");
        steps.push({
          nodeId: node.id,
          nodeType: "sendAsset",
          nodeLabel: label,
          result: { type: "action", actionType: "sendAsset", detail: `Manda el recurso «${name}»` },
        });
        break;
      }

      case "pauseAgent":
      case "resumeAgent": {
        steps.push({
          nodeId: node.id,
          nodeType: switchType,
          nodeLabel: label,
          result: {
            type: "action",
            actionType: switchType,
            detail: node.type === "pauseAgent" ? "Pausa el agente de IA" : "Reanuda el agente de IA",
          },
        });
        break;
      }

      case "humanTakeover": {
        steps.push({
          nodeId: node.id,
          nodeType: "humanTakeover",
          nodeLabel: label,
          result: { type: "human_takeover" },
        });
        shouldPause = true;
        break;
      }

      case "goToFlow": {
        const flowId = (data.flowId as string) || "(sin elegir)";
        steps.push({
          nodeId: node.id,
          nodeType: "goToFlow",
          nodeLabel: label,
          result: { type: "go_to_flow", flowId },
        });
        shouldPause = true;
        break;
      }

      case "enrollSequence": {
        const sequenceId = (data.sequenceId as string) || "(sin elegir)";
        steps.push({
          nodeId: node.id,
          nodeType: "enrollSequence",
          nodeLabel: label,
          result: { type: "enroll_sequence", sequenceId },
        });
        break;
      }

      // Etapa 4 (F46): el email y las dos acciones de agenda. En la
      // simulación no sale ningún email ni se toca ninguna reunión: se
      // muestra qué haría.
      case "send_email": {
        const to = (data.to as string) || "contact";
        const toLabel = EMAIL_TO_LABELS[to] ?? `a ${to}`;
        const subject = interpolate((data.subject as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "send_email",
          nodeLabel: label,
          result: { type: "action", actionType: "send_email", detail: `${toLabel}: ${subject || "(sin asunto)"}` },
        });
        break;
      }

      // Tirón 2, D3: el aviso por WhatsApp a un número. En la simulación no se manda nada.
      case "send_whatsapp_number": {
        const target = resolveWhatsAppTarget(data as never, variables);
        const text = interpolate((data.text as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "send_whatsapp_number",
          nodeLabel: label,
          result: {
            type: "action",
            actionType: "send_whatsapp_number",
            detail: target.ok ? `a ${target.phone}: ${text || "(sin texto)"}` : `se saltearía: ${target.reason}`,
          },
        });
        break;
      }

      // Grupos de WhatsApp: la encuesta a un grupo. En la simulación no se manda nada.
      case "send_poll": {
        const question = interpolate((data.question as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "send_poll",
          nodeLabel: label,
          result: { type: "action", actionType: "send_poll", detail: question ? `encuesta: ${question}` : "(sin pregunta)" },
        });
        break;
      }

      // Grupos de WhatsApp (00344): un mensaje o un recurso a un grupo, e invitar al contacto. No se manda nada.
      case "send_to_group": {
        const text = interpolate((data.text as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "send_to_group",
          nodeLabel: label,
          result: { type: "action", actionType: "send_to_group", detail: text ? `al grupo: ${text}` : data.assetId ? "un recurso al grupo" : "(sin mensaje)" },
        });
        break;
      }
      case "invite_to_group": {
        steps.push({
          nodeId: node.id,
          nodeType: "invite_to_group",
          nodeLabel: label,
          result: { type: "action", actionType: "invite_to_group", detail: data.linkOnly ? "le mandaría el link del grupo" : "lo sumaría al grupo (o le mandaría el link)" },
        });
        break;
      }

      // API de Conversiones (00328): en la simulación no se le manda nada a Meta.
      case "send_meta_event": {
        const eventName = typeof data.eventName === "string" && data.eventName.trim() ? data.eventName.trim() : "";
        steps.push({
          nodeId: node.id,
          nodeType: "send_meta_event",
          nodeLabel: label,
          result: { type: "action", actionType: "send_meta_event", detail: eventName ? `le avisaría a Meta: ${eventName}` : "(sin evento)" },
        });
        break;
      }

      // @plantilla-desde(servicios)
      // Servicios (F25): en la simulación no se toca ningún servicio.
      case "svc_complete_step":
      case "svc_change_phase":
      case "svc_start_challenge":
      case "svc_extend_service":
      case "svc_pause_service":
      case "svc_issue_certificate":
      case "svc_portal_invite": {
        steps.push({
          nodeId: node.id,
          nodeType: switchType,
          nodeLabel: label,
          result: { type: "action", actionType: switchType, detail: serviceActionDetail(switchType as ServiceActionType, data as ServiceActionData) },
        });
        break;
      }
      // @plantilla-hasta(servicios)
      // Calificación del lead (00329): en la simulación no se cambia nada.
      case "qualify_lead": {
        steps.push({
          nodeId: node.id,
          nodeType: "qualify_lead",
          nodeLabel: label,
          result: { type: "action", actionType: "qualify_lead", detail: describeQualifyStep(data as Partial<QualifyLeadStepData>) },
        });
        break;
      }

      // Diseñador IA (F57): en la simulación no se genera ningún diseño ni se llama al render.
      case "designGenerate": {
        const name = typeof data.templateName === "string" && data.templateName.trim() ? data.templateName.trim() : "";
        steps.push({
          nodeId: node.id,
          nodeType: "designGenerate",
          nodeLabel: label,
          result: { type: "action", actionType: "designGenerate", detail: name ? `generaría «${name}»` : "(sin plantilla)" },
        });
        break;
      }

      // Servicios A4 (F158): en la simulación no se manda nada a Slack.
      case "send_slack": {
        const text = interpolate((data.text as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "send_slack",
          nodeLabel: label,
          result: { type: "action", actionType: "send_slack", detail: text ? `mandaría a Slack: «${text.slice(0, 80)}»` : "(sin mensaje)" },
        });
        break;
      }

      // E15: el aviso al equipo. En la simulación no se crea ninguna notificación.
      case "notify_team": {
        const title = interpolate((data.title as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "notify_team",
          nodeLabel: label,
          result: { type: "action", actionType: "notify_team", detail: title || "(sin título)" },
        });
        break;
      }

      // @plantilla-desde(tareas)
      // Tareas (F22): en la simulación no se crea ninguna tarea.
      case "create_task": {
        const title = interpolate((data.title as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "create_task",
          nodeLabel: label,
          result: { type: "action", actionType: "create_task", detail: title || "(sin título)" },
        });
        break;
      }
      // @plantilla-hasta(tareas)

      // @plantilla-desde(tareas)
      // Tareas × CRM (R4): en la simulacion no se completa ninguna tarea.
      case "complete_task": {
        const key = interpolate((data.sourceKey as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "complete_task",
          nodeLabel: label,
          result: { type: "action", actionType: "complete_task", detail: key || "(sin clave)" },
        });
        break;
      }
      // @plantilla-hasta(tareas)

      case "cancel_booking": {
        steps.push({
          nodeId: node.id,
          nodeType: "cancel_booking",
          nodeLabel: label,
          result: { type: "action", actionType: "cancel_booking", detail: (data.status as string) || "cancelled_other" },
        });
        break;
      }

      case "set_booking_status": {
        steps.push({
          nodeId: node.id,
          nodeType: "set_booking_status",
          nodeLabel: label,
          result: { type: "action", actionType: "set_booking_status", detail: (data.status as string) || "" },
        });
        break;
      }

      // @plantilla-desde(ventas)
      case "mark_payment_paid": {
        steps.push({
          nodeId: node.id,
          nodeType: "mark_payment_paid",
          nodeLabel: label,
          result: { type: "action", actionType: "mark_payment_paid", detail: data.confirmed === true ? `cobrado por ${(data.method as string) || "el primer método habilitado"}` : "sin confirmar: no cobra nada" },
        });
        break;
      }
      // @plantilla-hasta(ventas)

      // @plantilla-desde(ventas)
      case "reschedule_payment": {
        steps.push({
          nodeId: node.id,
          nodeType: "reschedule_payment",
          nodeLabel: label,
          result: { type: "action", actionType: "reschedule_payment", detail: `+${Number(data.days) || 0} días` },
        });
        break;
      }
      // @plantilla-hasta(ventas)

      // @plantilla-desde(ventas)
      case "set_sale_status": {
        steps.push({
          nodeId: node.id,
          nodeType: "set_sale_status",
          nodeLabel: label,
          result: { type: "action", actionType: "set_sale_status", detail: (data.status as string) || "" },
        });
        break;
      }
      // @plantilla-hasta(ventas)

      case "subscribe":
      case "unsubscribe": {
        steps.push({
          nodeId: node.id,
          nodeType: switchType,
          nodeLabel: label,
          result: { type: node.type as "subscribe" | "unsubscribe" },
        });
        break;
      }

      case "commentReply": {
        const text = interpolate((data.text as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "commentReply",
          nodeLabel: label,
          result: { type: "comment_reply", text },
        });
        break;
      }

      case "privateReply": {
        const text = interpolate((data.text as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "privateReply",
          nodeLabel: label,
          result: { type: "private_reply", text },
        });
        break;
      }

      case "httpRequest": {
        const method = (data.method as string) || "GET";
        const url = interpolate((data.url as string) || "", variables);
        steps.push({
          nodeId: node.id,
          nodeType: "httpRequest",
          nodeLabel: label,
          result: { type: "http_request", method, url },
        });
        break;
      }

      default: {
        steps.push({
          nodeId: node.id,
          nodeType: node.type || "unknown",
          nodeLabel: label,
          result: {
            type: "error",
            message: `Tipo de paso desconocido: ${node.type}`,
          },
        });
      }
    }

    if (shouldPause) break;

    // Find next edge
    let nextEdge: Edge | undefined;
    if (nextHandle) {
      // Los alias del motor (`yes`/`no` de las condiciones viejas): la prueba sigue la misma arista que produccion.
      nextEdge = edges.find(
        (e) => e.source === node.id && (e.sourceHandle === nextHandle || (e.sourceHandle != null && SIM_HANDLE_ALIASES[e.sourceHandle] === nextHandle))
      );
    }
    if (!nextEdge && !strictHandle) {
      nextEdge = edges.find(
        (e) => e.source === node.id && !e.sourceHandle
      );
    }
    if (!nextEdge && !strictHandle) {
      // Try any edge from this source (fallback)
      nextEdge = edges.find((e) => e.source === node.id);
    }

    if (!nextEdge) {
      steps.push({
        nodeId: node.id,
        nodeType: "end",
        nodeLabel: "Fin",
        result: { type: "flow_end" },
      });
      return { steps, errors, completed: true };
    }

    currentNodeId = nextEdge.target;
  }

  if (stepCount >= maxSteps) {
    errors.push("La prueba se cortó: pasó los 50 pasos (puede haber un ciclo)");
  }

  return { steps, errors, completed: stepCount < maxSteps };
}
