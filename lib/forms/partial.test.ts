import { describe, expect, it } from "vitest";
import type { FormField } from "./fields";
import {
  abandonDecision,
  contactDefaultsFromHint,
  identityFromHint,
  lastFieldKey,
  parsePartialSettings,
  partialAnswers,
  partialPayloadSchema,
} from "./partial";
import { answersToStore, clearFormSession, hasResumableAnswers, readFormSession, sessionKey, writeFormSession, SESSION_TTL_MS, type KeyValueStore } from "./partial-session";

const f = (key: string, type: FormField["type"], extra: Partial<FormField> = {}): FormField => ({ id: key, key, type, label: key.toUpperCase(), required: false, ...extra });

const fields: FormField[] = [
  f("name", "short_text", { required: true }),
  f("email", "email", { required: true }),
  f("cv", "file", { file: { accept: ["application/pdf"], maxMb: 5, maxFiles: 1 } }),
  f("secret", "hidden", { hidden: { source: "fixed", value: "x" } }),
  f("src", "hidden", { hidden: { source: "url_param", param: "utm_source" } }),
  f("age", "number"),
];

describe("partialAnswers", () => {
  it("guarda solo lo válido, sin archivos ni ocultos fijos, con etiqueta", () => {
    const out = partialAnswers(fields, { name: "Ana", email: "mal", cv: "algo", secret: "y", src: "ig", age: "abc" });
    expect(out.values).toEqual({ name: "Ana", src: "ig" });
    expect(out.labeled.name).toEqual({ label: "NAME", type: "short_text", value: "Ana" });
    expect(out.count).toBe(1);
  });

  it("normaliza igual que el envío", () => {
    expect(partialAnswers(fields, { email: " ANA@Ejemplo.com " }).values).toEqual({ email: "ana@ejemplo.com" });
  });

  it("descarta claves que no son preguntas", () => {
    expect(partialAnswers(fields, { otra: "x" }).values).toEqual({});
  });
});

describe("lastFieldKey", () => {
  it("prefiere la que dijo el navegador si existe", () => {
    expect(lastFieldKey(fields, { name: "Ana", email: "a@b.co" }, "email")).toBe("email");
    expect(lastFieldKey(fields, { name: "Ana", email: "a@b.co" }, "inventada")).toBe("email");
    expect(lastFieldKey(fields, {})).toBeNull();
  });
});

describe("el pedido", () => {
  it("exige una sesión válida", () => {
    expect(partialPayloadSchema.safeParse({ session_id: "x", answers: {} }).success).toBe(false);
    expect(partialPayloadSchema.safeParse({ session_id: "11111111-1111-4111-8111-111111111111", answers: {} }).success).toBe(true);
  });
});

describe("abandono", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  it("lee los minutos; un valor raro vuelve a 30", () => {
    expect(parsePartialSettings({ abandonAfterMinutes: 60 }).abandonAfterMinutes).toBe(60);
    expect(parsePartialSettings({ abandonAfterMinutes: 7 }).abandonAfterMinutes).toBe(30);
    expect(parsePartialSettings(null).abandonAfterMinutes).toBe(30);
  });

  it("espera si hubo actividad, abandona si no, y no toca lo terminado", () => {
    expect(abandonDecision({ status: "in_progress", updatedAt: new Date("2026-12-01T11:50:00Z"), now, minutes: 30 })).toEqual({
      kind: "wait",
      until: new Date("2026-12-01T12:20:00Z"),
    });
    expect(abandonDecision({ status: "in_progress", updatedAt: new Date("2026-12-01T11:30:00Z"), now, minutes: 30 })).toEqual({ kind: "abandon" });
    expect(abandonDecision({ status: "completed", updatedAt: new Date("2026-11-01T00:00:00Z"), now, minutes: 30 })).toEqual({ kind: "skip" });
    expect(abandonDecision({ status: "abandoned", updatedAt: new Date("2026-11-01T00:00:00Z"), now, minutes: 30 })).toEqual({ kind: "skip" });
  });

  it("la identidad nunca lleva el nombre", () => {
    const identity = identityFromHint({ email: "a@b.co", social: { instagram: "ana" } });
    expect(identity).toMatchObject({ email: "a@b.co", instagram: "ana", phone: null });
    expect(Object.keys(identity)).not.toContain("display_name");
    expect(contactDefaultsFromHint({ display_name: "Ana", country: "AR" })).toEqual({ display_name: "Ana", country: "AR" });
    expect(contactDefaultsFromHint({})).toEqual({});
  });
});

describe("la sesión del navegador", () => {
  function memory(): KeyValueStore & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
  }
  const sid = "11111111-1111-4111-8111-111111111111";

  it("guarda y lee; vence a los 30 días", () => {
    const store = memory();
    writeFormSession(store, "Mi-Form", { sid, versionId: "v", answers: { name: "Ana" }, stepIndex: 2, started: true, savedAt: 1000 });
    expect(store.data.has(sessionKey("mi-form"))).toBe(true);
    expect(readFormSession(store, "mi-form", 2000)).toMatchObject({ sid, stepIndex: 2, started: true, answers: { name: "Ana" } });
    expect(readFormSession(store, "mi-form", 1000 + SESSION_TTL_MS + 1)).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it("un JSON roto, un sid raro o un almacenamiento que lanza no rompen nada", () => {
    const store = memory();
    store.setItem(sessionKey("f"), "{no-json");
    expect(readFormSession(store, "f", 0)).toBeNull();
    store.setItem(sessionKey("f"), JSON.stringify({ sid: "x", savedAt: 0 }));
    expect(readFormSession(store, "f", 0)).toBeNull();
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("lleno");
      },
      removeItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(readFormSession(broken, "f", 0)).toBeNull();
    expect(() => writeFormSession(broken, "f", { sid, versionId: "", answers: {}, stepIndex: 0, started: false, savedAt: 0 })).not.toThrow();
    expect(() => clearFormSession(broken, "f")).not.toThrow();
    expect(readFormSession(null, "f", 0)).toBeNull();
  });

  it("retomar solo si hay algo respondido, y sin ocultos ni vacíos", () => {
    expect(hasResumableAnswers(null)).toBe(false);
    expect(hasResumableAnswers({ sid, versionId: "", answers: { a: "", b: [] }, stepIndex: 0, started: false, savedAt: 0 })).toBe(false);
    expect(answersToStore({ a: "x", src: "ig", b: "", c: null }, new Set(["src"]))).toEqual({ a: "x" });
  });
});
