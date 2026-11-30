"use client";

import { useState } from "react";
import { AlertTriangle, CalendarDays, ChevronDown, ChevronRight, ChevronUp, ExternalLink, GripVertical, Info, MessageCircle, Minus, Play, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FormField } from "@/lib/forms/fields";
import { FALLBACK_ID, type EndResult, type SuccessConfig } from "@/lib/forms/success";
import { branchSummary, moveBranch, newBranch, resultSummary } from "@/lib/forms/end-editor";
import type { SuccessProblems } from "@/lib/forms/success-checks";
import { issueText } from "@/lib/forms/success-checks";
import type { EndEventsState } from "./use-end-events";

type Branches = Extract<SuccessConfig, { mode: "branches" }>;

function DestIcon({ kind }: { kind: "message" | "event" | "url" }) {
  const Icon = kind === "message" ? MessageCircle : kind === "event" ? CalendarDays : ExternalLink;
  return <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />;
}

function Badge({ tone, children }: { tone: "red" | "amber"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[0.6875rem] font-semibold",
        tone === "red" ? "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-200" : "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200",
      )}
    >
      <AlertTriangle className="h-3 w-3" aria-hidden />
      {children}
    </span>
  );
}

/**
 * La lista de caminos: en orden, se ordena arrastrando (o con «Subir»/«Bajar» desde el teclado), cada uno con
 * el resumen de su condición y de su destino. «Si no se cumple ninguno» siempre está y va el último.
 */
export function BranchesList({
  success,
  onChange,
  fields,
  events,
  problems,
  activeId,
  onOpen,
  onTest,
  disabled,
}: {
  success: Branches;
  onChange: (next: Branches) => void;
  fields: FormField[];
  events: EndEventsState;
  problems: SuccessProblems;
  activeId: string | null;
  onOpen: (id: string) => void;
  onTest: () => void;
  disabled: boolean;
}) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const move = (from: number, to: number) => onChange({ ...success, branches: moveBranch(success.branches, from, to) });

  function add() {
    const branch = newBranch(success.branches.length + 1);
    onChange({ ...success, branches: [...success.branches, branch] });
    onOpen(branch.id);
  }

  const card = (id: string, index: number | null, name: string, summary: string, result: EndResult) => {
    const dest = resultSummary(result, events.byId);
    const marks = problems.byPath[id];
    return (
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <span
          className={cn(
            "mt-0.5 flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[0.6875rem] font-bold",
            index === null ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground",
          )}
          aria-hidden
        >
          {index === null ? <Minus className="h-3 w-3" /> : index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{name}</span>
          <span className="block text-xs text-muted-foreground">{summary}</span>
          <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <DestIcon kind={dest.kind} />
            <span className="truncate">{dest.text}</span>
          </span>
          {(marks?.incomplete || marks?.broken || marks?.errors) && (
            <span className="mt-1 flex flex-wrap gap-1">
              {marks.incomplete && <Badge tone="amber">Incompleto · {issueText(marks.incomplete[0])}</Badge>}
              {marks.broken && <Badge tone="red">Destino roto</Badge>}
              {marks.errors && <Badge tone="red">{marks.errors[0]}</Badge>}
            </span>
          )}
        </span>
        <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold">Caminos</p>
        <span className="text-xs text-muted-foreground">Gana el primero que se cumple</span>
      </div>
      <ol className="space-y-2" aria-label="Caminos, en orden">
        {success.branches.map((branch, index) => (
          <li
            key={branch.id}
            draggable={!disabled}
            onDragStart={(e) => {
              setDragFrom(index);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", branch.id);
            }}
            onDragOver={(e) => {
              if (dragFrom === null) return;
              e.preventDefault();
              setDropAt(index);
            }}
            onDragEnd={() => {
              setDragFrom(null);
              setDropAt(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragFrom !== null) move(dragFrom, index);
              setDragFrom(null);
              setDropAt(null);
            }}
            className={cn(
              "flex items-stretch gap-1 rounded-xl border bg-card transition-colors",
              activeId === branch.id ? "border-primary-edge ring-1 ring-primary-edge" : "border-border",
              dropAt === index && dragFrom !== null && dragFrom !== index && "border-dashed border-primary-edge",
            )}
          >
            <span className="flex cursor-grab items-center pl-1.5 text-muted-foreground" aria-hidden>
              <GripVertical className="h-4 w-4" />
            </span>
            <button type="button" onClick={() => onOpen(branch.id)} className="flex min-w-0 flex-1 py-2.5 pr-2 text-left" aria-label={`Editar el camino ${index + 1}${branch.name ? `, ${branch.name}` : ""}`}>
              {card(branch.id, index, branch.name.trim() || `Camino ${index + 1}`, branchSummary(branch, fields), branch.result)}
            </button>
            {!disabled && success.branches.length > 1 && (
              <span className="flex flex-col justify-center border-l border-border">
                <button type="button" aria-label={`Subir el camino ${index + 1}`} disabled={index === 0} onClick={() => move(index, index - 1)} className="px-1.5 py-1 text-muted-foreground hover:text-foreground disabled:opacity-30">
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Bajar el camino ${index + 1}`}
                  disabled={index === success.branches.length - 1}
                  onClick={() => move(index, index + 1)}
                  className="px-1.5 py-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                >
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                </button>
              </span>
            )}
          </li>
        ))}
        <li className={cn("flex rounded-xl border bg-muted/30", activeId === FALLBACK_ID ? "border-primary-edge ring-1 ring-primary-edge" : "border-border")}>
          <button type="button" onClick={() => onOpen(FALLBACK_ID)} className="flex min-w-0 flex-1 py-2.5 pl-3 pr-2 text-left" aria-label="Editar «Si no se cumple ninguno»">
            {card(FALLBACK_ID, null, "Si no se cumple ninguno", "Si no se cumple ningún camino", success.fallback)}
          </button>
        </li>
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        {!disabled && success.branches.length < 20 && (
          <button type="button" onClick={add} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-accent">
            <Plus className="h-3.5 w-3.5" aria-hidden /> Añadir camino
          </button>
        )}
        <span className="flex-1" />
        <button type="button" onClick={onTest} className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-accent">
          <Play className="h-3.5 w-3.5" aria-hidden /> Probar caminos
        </button>
      </div>
      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        Se revisan de arriba abajo y gana el primero que se cumple; arrastra para cambiar el orden. Cada camino muestra un mensaje o lleva a otra página, que puede ser un
        evento de la agenda.
      </p>
    </div>
  );
}
