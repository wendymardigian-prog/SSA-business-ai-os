import { describe, it, expect } from "vitest";
import type { FormField } from "./fields";
import type { SuccessBranch, SuccessConfig } from "./success";
import { branchIssues, branchesUsingField, endResolver, knownPaths, resolveEnd, type EventInfo } from "./success-paths";

const OPTIONS = ["Menos de 100.000 €", "100.000–250.000 €", "250.000–500.000 €", "Más de 500.000 €"];
const fields = [
  { key: "nombre_completo", type: "short_text", label: "Nombre completo" },
  { key: "email", type: "email", label: "Email" },
  { key: "telefono", type: "phone", label: "Teléfono" },
  { key: "facturacion", type: "single_select", label: "4. Facturación anual", options: OPTIONS },
  { key: "empleados", type: "number", label: "Empleados" },
] as unknown as FormField[];

const branch = (id: string, name: string, conditions: SuccessBranch["conditions"], result: SuccessBranch["result"]): SuccessBranch => ({ id, name, conditions, result });

const evA: EventInfo = { id: "ev-a", name: "Llamada de consultoría A", url: "https://os.x.com/calendario/ventas/llamada-a" };
const evOff: EventInfo = { id: "ev-off", name: "Apagado", url: null };
const events = new Map([evA, evOff].map((e) => [e.id, e]));

const success: SuccessConfig = {
  mode: "branches",
  branches: [
    branch(
      "c_alta0001",
      "Facturación alta",
      { logic: "and", conditions: [{ field: "answer.facturacion", operator: "is_any_of", values: ["250.000–500.000 €", "Más de 500.000 €"], valueType: "single_select" }] },
      {
        kind: "page",
        dest: "event",
        eventTypeId: "ev-a",
        params: [
          { key: "name", value: { kind: "var", path: "answer.nombre_completo" } },
          { key: "email", value: { kind: "var", path: "answer.email" } },
          { key: "phone", value: { kind: "var", path: "answer.telefono" } },
        ],
      },
    ),
    branch(
      "c_media002",
      "Facturación media",
      { logic: "and", conditions: [{ field: "answer.facturacion", operator: "is", value: "100.000–250.000 €", valueType: "single_select" }] },
      { kind: "page", dest: "url", url: "https://realestaterocket.io/llamada-b", params: [{ key: "email", value: { kind: "var", path: "answer.email" } }] },
    ),
    branch(
      "c_noqual03",
      "No cualifica",
      { logic: "and", conditions: [{ field: "answer.facturacion", operator: "is", value: "Menos de 100.000 €", valueType: "single_select" }] },
      { kind: "message", title: "Gracias por tu interés, {{answer.nombre_completo}}", body: "No encajas todavía." },
    ),
  ],
  fallback: { kind: "message", title: "¡Gracias!", body: "Te escribiremos." },
};

function answersOf(values: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }]));
}

function run(cfg: SuccessConfig, values: Record<string, unknown>, extra: { number?: number; known?: Set<string> } = {}) {
  const texts = Object.fromEntries(Object.entries(values).map(([k, value]) => [k, String(value ?? "")]));
  return resolveEnd({
    success: cfg,
    resolve: endResolver({ fields, answers: answersOf(values), attribution: { utm_source: "meta" }, contactIsNew: true }),
    ctx: { formName: "Encuesta", answers: texts, number: extra.number ?? 1043, attribution: { utm_source: "meta" } },
    events,
    known: extra.known ?? knownPaths(fields),
  });
}

const laura = { nombre_completo: "Laura Gómez", email: "laura@inmogomez.es", telefono: "+34600123456" };

describe("resolveEnd · caminos", () => {
  it("250.000–500.000 € va al evento A con name, email, phone y rid", () => {
    const r = run(success, { ...laura, facturacion: "250.000–500.000 €" });
    expect(r.outcome.path).toEqual({ id: "c_alta0001", name: "Facturación alta" });
    expect(r.rendered).toMatchObject({ mode: "redirect", target: "event", eventName: "Llamada de consultoría A" });
    expect(r.rendered.url).toBe("https://os.x.com/calendario/ventas/llamada-a?name=Laura%20G%C3%B3mez&email=laura%40inmogomez.es&phone=%2B34600123456&rid=1043");
    expect(r.outcome).toMatchObject({ kind: "page", url: r.rendered.url });
  });

  it("100.000–250.000 € va a la dirección del camino 2", () => {
    const r = run(success, { ...laura, facturacion: "100.000–250.000 €" });
    expect(r.outcome.path?.id).toBe("c_media002");
    expect(r.rendered).toMatchObject({ mode: "redirect", target: "url", url: "https://realestaterocket.io/llamada-b?email=laura%40inmogomez.es" });
  });

  it("un camino con mensaje resuelve sus variables", () => {
    const r = run(success, { ...laura, facturacion: "Menos de 100.000 €" });
    expect(r.rendered).toMatchObject({ mode: "message", title: "Gracias por tu interés, Laura Gómez" });
    expect(r.outcome).toEqual({ path: { id: "c_noqual03", name: "No cualifica" }, kind: "message" });
  });

  it("si ninguno se cumple, «Si no se cumple ninguno»", () => {
    const r = run(success, { ...laura });
    expect(r.outcome.path).toBeNull();
    expect(r.rendered).toMatchObject({ mode: "message", title: "¡Gracias!" });
    expect(r.evaluated.map((e) => e.passed)).toEqual([false, false, false]);
  });

  it("gana el PRIMERO que se cumple: el orden manda", () => {
    const always = { logic: "and" as const, conditions: [{ field: "answer.email", operator: "is_not_empty", valueType: "text" as const }] };
    const cfg: SuccessConfig = {
      mode: "branches",
      branches: [branch("c_first001", "Primero", always, { kind: "message", title: "uno" }), branch("c_secnd002", "Segundo", always, { kind: "message", title: "dos" })],
      fallback: { kind: "message", title: "no" },
    };
    expect(run(cfg, laura).rendered.title).toBe("uno");
    const swapped: SuccessConfig = { ...cfg, branches: [...cfg.branches].reverse() };
    const r = run(swapped, laura);
    expect(r.rendered.title).toBe("dos");
    expect(r.evaluated).toEqual([{ id: "c_secnd002", passed: true }]);
  });

  it("«alguna» (or) y «todas» (and)", () => {
    const conds = [
      { field: "answer.facturacion", operator: "is", value: "Más de 500.000 €", valueType: "single_select" as const },
      { field: "answer.empleados", operator: "gt", value: "10", valueType: "number" as const },
    ];
    const mk = (logic: "and" | "or"): SuccessConfig => ({ mode: "branches", branches: [branch("c_logic001", "L", { logic, conditions: conds }, { kind: "message", title: "sí" })], fallback: { kind: "message", title: "no" } });
    const values = { ...laura, facturacion: "Más de 500.000 €", empleados: 3 };
    expect(run(mk("or"), values).rendered.title).toBe("sí");
    expect(run(mk("and"), values).rendered.title).toBe("no");
    expect(run(mk("and"), { ...values, empleados: 12 }).rendered.title).toBe("sí");
  });

  it("un camino incompleto (pregunta borrada, sin condiciones o a medias) se salta, nunca se cumple", () => {
    const cfg: SuccessConfig = {
      mode: "branches",
      branches: [
        branch("c_vacio001", "Vacío", { logic: "and", conditions: [] }, { kind: "message", title: "vacío" }),
        branch("c_borra002", "Borrada", { logic: "and", conditions: [{ field: "answer.ya_no_esta", operator: "is_empty", valueType: "text" }] }, { kind: "message", title: "borrada" }),
        branch("c_medio003", "A medias", { logic: "and", conditions: [{ field: "answer.email", operator: "is", value: "", valueType: "text" }] }, { kind: "message", title: "medias" }),
        branch("c_bien0004", "Bien", { logic: "and", conditions: [{ field: "answer.email", operator: "contains", value: "@", valueType: "text" }] }, { kind: "message", title: "bien" }),
      ],
      fallback: { kind: "message", title: "no" },
    };
    const r = run(cfg, laura);
    expect(r.rendered.title).toBe("bien");
    expect(r.evaluated.filter((e) => e.skipped).map((e) => e.id)).toEqual(["c_vacio001", "c_borra002", "c_medio003"]);
  });

  it("destino roto: el evento apagado manda al por defecto y queda anotado", () => {
    const cfg: SuccessConfig = {
      ...success,
      mode: "branches",
      branches: [{ ...(success as Extract<SuccessConfig, { mode: "branches" }>).branches[0], result: { kind: "page", dest: "event", eventTypeId: "ev-off", params: [] } }],
    };
    const r = run(cfg, { ...laura, facturacion: "Más de 500.000 €" });
    expect(r.rendered).toMatchObject({ mode: "message", title: "¡Gracias!" });
    expect(r.outcome).toMatchObject({ path: null, kind: "message", broken: [{ id: "c_alta0001", eventTypeId: "ev-off" }] });
  });

  it("un evento que ya no existe (borrado) también es destino roto", () => {
    const cfg: SuccessConfig = { mode: "page", page: { kind: "page", dest: "event", eventTypeId: "ev-borrado", params: [] } };
    const r = run(cfg, laura);
    expect(r.rendered).toMatchObject({ mode: "message", title: "¡Gracias!" });
    expect(r.outcome.broken).toEqual([{ id: "page", eventTypeId: "ev-borrado" }]);
  });

  it("si el por defecto también está roto, el mensaje de siempre", () => {
    const cfg: SuccessConfig = { mode: "branches", branches: [], fallback: { kind: "page", dest: "event", eventTypeId: "ev-off", params: [] } };
    const r = run(cfg, laura);
    expect(r.rendered).toMatchObject({ mode: "message", title: "¡Gracias!" });
    expect(r.outcome.broken).toEqual([{ id: "fallback", eventTypeId: "ev-off" }]);
  });

  it("mensaje y página fija siguen funcionando", () => {
    expect(run({ mode: "message", title: "Hola {{answer.nombre_completo}}" }, laura).rendered.title).toBe("Hola Laura Gómez");
    const page = run({ mode: "page", page: { kind: "page", dest: "url", url: "https://x.com", params: [{ key: "s", value: { kind: "var", path: "utm.source" } }] } }, laura);
    expect(page.rendered).toMatchObject({ mode: "redirect", url: "https://x.com/?s=meta" });
  });

  it("condiciones sobre UTM y contacto nuevo", () => {
    const cfg: SuccessConfig = {
      mode: "branches",
      branches: [
        branch("c_utm00001", "Meta nuevo", { logic: "and", conditions: [
          { field: "utm.source", operator: "is", value: "META", valueType: "text" },
          { field: "contact.is_new", operator: "is_true", valueType: "boolean" },
        ] }, { kind: "message", title: "meta" }),
      ],
      fallback: { kind: "message", title: "no" },
    };
    expect(run(cfg, laura).rendered.title).toBe("meta");
  });
});

describe("branchIssues y branchesUsingField", () => {
  it("dice por qué un camino está incompleto", () => {
    const known = knownPaths(fields);
    expect(branchIssues({ conditions: { logic: "and", conditions: [] } }, known)).toEqual(["no_conditions"]);
    expect(branchIssues({ conditions: { logic: "and", conditions: [{ field: "answer.x", operator: "is_empty" }] } }, known)).toEqual(["missing_field"]);
    expect(branchIssues({ conditions: { logic: "and", conditions: [{ field: "answer.facturacion", operator: "is_any_of", values: [] }] } }, known)).toEqual(["half_condition"]);
    expect(branchIssues({ conditions: { logic: "and", conditions: [{ field: "answer.empleados", operator: "between", value: "1", value2: "" }] } }, known)).toEqual(["half_condition"]);
    expect(branchIssues({ conditions: { logic: "and", conditions: [{ field: "answer.email", operator: "is_not_empty" }] } }, known)).toEqual([]);
  });

  it("qué caminos usa una pregunta (para «Decide los caminos…»)", () => {
    expect(branchesUsingField(success, "facturacion")).toEqual([1, 2, 3]);
    expect(branchesUsingField(success, "email")).toEqual([]);
    expect(branchesUsingField({ mode: "message" }, "facturacion")).toEqual([]);
  });
});
