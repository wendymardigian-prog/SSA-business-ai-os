"use client";

import { InsertSystemLinkButton } from "@/components/editor/system-link-picker";
import { TextSystemLinks } from "@/components/editor/system-links-summary";
import { insertAtField } from "@/lib/editor/insert-at-field";
import { useEffect, useState } from "react";
import Link from "next/link";
import { loadWhatsAppChannelOptions } from "@/lib/actions/flow-node-options";
import type { SendWhatsAppNumberData } from "@/lib/flow-engine/nodes/send-whatsapp-number";
import { WhatsappBanRiskNotice } from "@/components/channels/whatsapp-ban-risk-notice";
import { FieldEmojiButton } from "@/components/ui/emoji-picker";
import { resolveWhatsAppTarget } from "@/lib/flow-engine/whatsapp-target";
import { PhoneInput } from "@/components/ui/phone-input";
import { BusinessTimeNote } from "@/components/ui/business-time-note";
import { DEFAULT_SEND_WINDOW, sendWindowProblem } from "@/lib/flow-engine/send-window";
import { MAX_HOURS_BEFORE, normalizeHoursBefore } from "@/lib/flow-engine/team-wrote";
import { WhatsappDeliveryFields } from "./whatsapp-delivery-fields";
import { VariableChips } from "./variable-chips";

const inputClass = "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-disabled-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring";
const labelClass = "mb-2 block text-xs font-semibold text-foreground";

/**
 * El panel de «Enviar WhatsApp a un número» (Tirón 2, D3): a quién (un número fijo o una variable), por qué canal de WhatsApp
 * y qué texto. Sin contacto: sirve para avisar a alguien que no es un contacto. Si no hay ningún WhatsApp conectado, lo dice.
 */
export function SendWhatsAppNumberPanel({
  data: raw,
  onChange,
  availableVariables,
}: {
  data: Record<string, unknown>;
  onChange: (data: Record<string, unknown>) => void;
  availableVariables?: string[];
}) {
  const data = raw as SendWhatsAppNumberData & Record<string, unknown>;
  const [channels, setChannels] = useState<Array<{ id: string; name: string }> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadWhatsAppChannelOptions()
      .then((res) => {
        if (cancelled) return;
        if (res.ok) setChannels(res.channels);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const set = (patch: Partial<SendWhatsAppNumberData>) => onChange({ ...data, ...patch });
  const mode = data.to ?? "fixed";
  const [target, setTarget] = useState<"text" | "toVariable">("text");
  const insert = (variable: string) => {
    const token = `{{${variable}}}`;
    if (target === "toVariable" && mode === "variable") set({ toVariable: `${data.toVariable ?? ""}${token}` });
    else set({ text: `${data.text ?? ""}${token}` });
  };

  // Lo que se entiende del destino con lo que hay escrito (un número fijo se valida acá mismo; una variable, al correr).
  const fixedCheck = mode === "fixed" && (data.fixedPhone ?? "").trim() ? resolveWhatsAppTarget({ to: "fixed", fixedPhone: data.fixedPhone }, {}) : null;

  return (
    <div className="space-y-4">
      <WhatsappBanRiskNotice />

      <div>
        <label htmlFor="wa-to" className={labelClass}>A quién</label>
        <select id="wa-to" value={mode} onChange={(e) => set({ to: e.target.value as "fixed" | "variable" })} className={inputClass}>
          <option value="fixed">Un número fijo</option>
          <option value="variable">El número de una variable</option>
        </select>
        {mode === "fixed" ? (
          <>
            <PhoneInput className="mt-2" label="Número de WhatsApp" value={data.fixedPhone ?? ""} onChange={(next) => set({ fixedPhone: next })} />
            {fixedCheck && !fixedCheck.ok && <p role="alert" className="mt-1.5 text-xs text-destructive">{fixedCheck.reason}</p>}
            {fixedCheck?.ok && <p className="mt-1.5 text-xs text-muted-foreground">Se va a mandar a {fixedCheck.phone}.</p>}
          </>
        ) : (
          <>
            <input aria-label="Variable con el número" type="text" value={data.toVariable ?? ""} onFocus={() => setTarget("toVariable")} onChange={(e) => set({ toVariable: e.target.value })} placeholder="{{webhook.payload.telefono}}" className={`${inputClass} mt-2 font-mono`} /> {/* @plantilla-quitar(webhooks) */}
            {/* @plantilla-sin(webhooks): <input aria-label="Variable con el número" type="text" value={data.toVariable ?? ""} onFocus={() => setTarget("toVariable")} onChange={(e) => set({ toVariable: e.target.value })} placeholder="{{contact.phone}}" className={`${inputClass} mt-2 font-mono`} /> */}
            <p className="mt-1.5 text-xs text-muted-foreground">Si la variable está vacía o no es un número válido, el paso se saltea y queda anotado.</p>
          </>
        )}
      </div>

      <div>
        <label htmlFor="wa-channel" className={labelClass}>Canal de WhatsApp</label>
        <select id="wa-channel" value={data.channelId ?? ""} onChange={(e) => set({ channelId: e.target.value })} className={inputClass}>
          <option value="">{channels === null && !failed ? "Cargando…" : "Elegí un canal"}</option>
          {(channels ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {channels !== null && channels.length === 0 && (
          <p role="status" className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
            Conectá un WhatsApp en <Link href="/dashboard/settings/channels" className="underline">Canales</Link> para usar este paso.
          </p>
        )}
        {failed && <p role="alert" className="mt-1.5 text-xs text-destructive">No pude cargar los canales. Volvé a abrir el paso.</p>}
        {!data.channelId && channels !== null && channels.length > 0 && <p className="mt-1.5 text-xs text-muted-foreground">Sin canal el paso no manda nada.</p>}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="wa-text" className={labelClass}>Mensaje</label>
          <span className="flex items-center gap-1.5">
            <FieldEmojiButton targetId="wa-text" value={data.text ?? ""} onChange={(text) => set({ text })} />
            <InsertSystemLinkButton onInsert={(snippet) => set({ text: insertAtField("wa-text", data.text ?? "", snippet) })} />
          </span>
        </div>
        <textarea id="wa-text" rows={4} value={data.text ?? ""} onFocus={() => setTarget("text")} onChange={(e) => set({ text: e.target.value })} placeholder="Nuevo lead: {{webhook.payload.nombre}}" className={inputClass} /> {/* @plantilla-quitar(webhooks) */}
        {/* @plantilla-sin(webhooks): <textarea id="wa-text" rows={4} value={data.text ?? ""} onFocus={() => setTarget("text")} onChange={(e) => set({ text: e.target.value })} placeholder="Nuevo lead: {{contact.first_name}}" className={inputClass} /> */}
        <TextSystemLinks text={data.text ?? ""} />
        <p className="mt-1.5 text-xs text-muted-foreground">Podés usar variables. Si el número es de un contacto marcado «no contactar», no se manda.</p>
      </div>

      <div>
        <label htmlFor="wa-media" className={labelClass}>Archivo por link (opcional)</label>
        <input id="wa-media" type="url" value={data.mediaUrl ?? ""} onChange={(e) => set({ mediaUrl: e.target.value })} placeholder="https://…/archivo.pdf" className={inputClass} />
        {(data.mediaUrl ?? "").trim() && (
          <select aria-label="Tipo de archivo" value={data.mediaType ?? "image"} onChange={(e) => set({ mediaType: e.target.value })} className={`${inputClass} mt-2`}>
            <option value="image">Imagen</option>
            <option value="video">Video</option>
            <option value="audio">Audio</option>
            <option value="document">Documento</option>
          </select>
        )}
      </div>

      <div>
        <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <input
            type="checkbox"
            checked={data.windowEnabled === true}
            onChange={(e) => set({ windowEnabled: e.target.checked, windowFrom: data.windowFrom ?? DEFAULT_SEND_WINDOW.from, windowTo: data.windowTo ?? DEFAULT_SEND_WINDOW.to })}
          />
          Mandar solo en este horario
        </label>
        {data.windowEnabled === true ? (
          <div className="mt-2 space-y-2">
            <div className="flex items-center gap-2 text-xs text-foreground">
              <label htmlFor="wa-window-from">De</label>
              <input id="wa-window-from" type="time" value={data.windowFrom ?? DEFAULT_SEND_WINDOW.from} onChange={(e) => set({ windowFrom: e.target.value })} className={`${inputClass} w-auto`} />
              <label htmlFor="wa-window-to">a</label>
              <input id="wa-window-to" type="time" value={data.windowTo ?? DEFAULT_SEND_WINDOW.to} onChange={(e) => set({ windowTo: e.target.value })} className={`${inputClass} w-auto`} />
            </div>
            {sendWindowProblem(data) ? (
              <p role="alert" className="text-xs text-destructive">{sendWindowProblem(data)}</p>
            ) : (
              <BusinessTimeNote times={[data.windowFrom ?? DEFAULT_SEND_WINDOW.from, data.windowTo ?? DEFAULT_SEND_WINDOW.to]} />
            )}
            <p className="text-xs text-muted-foreground">Si el mensaje le toca fuera de este horario, no se pierde: queda esperando y sale cuando abre.</p>
          </div>
        ) : (
          <p className="mt-1.5 text-xs text-muted-foreground">Apagado, el mensaje sale a la hora que le toca, de día o de noche.</p>
        )}
      </div>

      <div>
        <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <input type="checkbox" checked={data.skipIfTeamWrote === true} onChange={(e) => set({ skipIfTeamWrote: e.target.checked })} />
          No mandar si ya le escribiste
        </label>
        {data.skipIfTeamWrote === true ? (
          <div className="mt-2 space-y-2">
            <div className="flex items-center gap-2 text-xs text-foreground">
              <label htmlFor="wa-team-hours-before">Contar también las</label>
              <input
                id="wa-team-hours-before"
                type="number"
                min={0}
                max={MAX_HOURS_BEFORE}
                step={1}
                value={data.teamWroteHoursBefore ?? ""}
                onChange={(e) => set({ teamWroteHoursBefore: e.target.value === "" ? undefined : normalizeHoursBefore(e.target.value) })}
                placeholder="0"
                className={`${inputClass} w-20`}
              />
              <span>horas antes</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {normalizeHoursBefore(data.teamWroteHoursBefore) > 0
                ? `Si alguien del equipo le escribió por WhatsApp (desde el teléfono o la bandeja) en las ${normalizeHoursBefore(data.teamWroteHoursBefore)} h antes de que arrancara la automatización o después, este mensaje no sale. Lo de antes no cuenta. Se mira justo antes de mandar.`
                : "Si alguien del equipo le escribió por WhatsApp (desde el teléfono o la bandeja) después de que arrancó la automatización, este mensaje no sale. Lo de antes no cuenta: poné horas para sumar, por ejemplo, el chat en el que le pasaste el link. Se mira justo antes de mandar."}
            </p>
          </div>
        ) : (
          <p className="mt-1.5 text-xs text-muted-foreground">Apagado, el mensaje sale aunque ya le hayas escrito.</p>
        )}
      </div>

      <VariableChips variables={availableVariables} onInsert={(_token, variable) => insert(variable)} hint={`Tocá una variable para agregarla ${target === "toVariable" && mode === "variable" ? "al número" : "al mensaje"}.`} />

      <WhatsappDeliveryFields idPrefix="wa-number" value={(data as { delivery?: unknown }).delivery} onChange={(delivery) => onChange({ ...data, delivery })} />
    </div>
  );
}
