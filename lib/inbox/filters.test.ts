import { describe, it, expect } from "vitest";
import {
  countActiveFilters,
  needsServerToFilter,
  matchesInboxRow,
  statusForQuery,
  EMPTY_INBOX_FILTERS,
  ASSIGNMENT_UNASSIGNED,
  type InboxFilters,
  type FilterableRow,
} from "./filters";

const filtros = (over: Partial<InboxFilters> = {}): InboxFilters => ({
  ...EMPTY_INBOX_FILTERS,
  ...over,
});

const fila = (over: Partial<FilterableRow> = {}): FilterableRow => ({
  status: "open",
  platform: "instagram",
  last_message_at: "2026-09-07T15:00:00.000Z",
  created_at: "2026-09-01T10:00:00.000Z",
  last_message_preview: "hola, quiero info",
  contacts: { display_name: "Ana Gomez" },
  ...over,
});

const SIN_RANGO = { from: null, to: null };

describe("countActiveFilters", () => {
  it("la bandeja recien abierta no tiene filtros activos", () => {
    expect(countActiveFilters(filtros())).toBe(0);
  });

  it("cambiar el estado por default si cuenta", () => {
    expect(countActiveFilters(filtros({ status: "closed" }))).toBe(1);
    expect(countActiveFilters(filtros({ status: "all" }))).toBe(1);
  });

  it("una categoria multi-valor cuenta como un filtro, no como uno por valor", () => {
    expect(countActiveFilters(filtros({ tagIds: ["a", "b", "c"] }))).toBe(1);
  });

  it("suma las categorias entre si", () => {
    const f = filtros({
      search: "ana",
      platforms: ["whatsapp"],
      tagIds: ["a"],
      assignment: [ASSIGNMENT_UNASSIGNED],
      datePreset: "7d",
    });
    expect(countActiveFilters(f)).toBe(5);
  });
});

describe("needsServerToFilter", () => {
  it("estado, canal y fecha se pueden resolver en el cliente", () => {
    expect(needsServerToFilter(filtros({ status: "closed", platforms: ["whatsapp"], datePreset: "hoy" }))).toBe(false);
  });

  it("los tags no: viven en el contacto", () => {
    expect(needsServerToFilter(filtros({ tagIds: ["a"] }))).toBe(true);
  });

  it("la asignacion tampoco: depende del setter y del vendedor", () => {
    expect(needsServerToFilter(filtros({ assignment: [ASSIGNMENT_UNASSIGNED] }))).toBe(true);
  });
});

describe("matchesInboxRow", () => {
  it("sin filtros entra cualquier fila", () => {
    expect(matchesInboxRow(fila(), filtros({ status: "all" }), SIN_RANGO)).toBe(true);
  });

  it("filtra por estado", () => {
    expect(matchesInboxRow(fila({ status: "closed" }), filtros(), SIN_RANGO)).toBe(false);
    expect(matchesInboxRow(fila({ status: "open" }), filtros(), SIN_RANGO)).toBe(true);
  });

  it("'todas' deja pasar cualquier estado", () => {
    expect(matchesInboxRow(fila({ status: "snoozed" }), filtros({ status: "all" }), SIN_RANGO)).toBe(true);
  });

  it("filtra por canal, aceptando varios", () => {
    const f = filtros({ platforms: ["whatsapp", "instagram"] });
    expect(matchesInboxRow(fila({ platform: "instagram" }), f, SIN_RANGO)).toBe(true);
    expect(matchesInboxRow(fila({ platform: "telegram" }), f, SIN_RANGO)).toBe(false);
  });

  it("filtra por rango de fechas", () => {
    const rango = { from: "2026-09-07T03:00:00.000Z", to: null };
    expect(matchesInboxRow(fila({ last_message_at: "2026-09-07T15:00:00.000Z" }), filtros(), rango)).toBe(true);
    expect(matchesInboxRow(fila({ last_message_at: "2026-09-06T15:00:00.000Z" }), filtros(), rango)).toBe(false);
  });

  it("una conversacion sin mensajes se ubica por su fecha de creacion", () => {
    const row = fila({ last_message_at: null, created_at: "2026-09-07T15:00:00.000Z" });
    expect(matchesInboxRow(row, filtros(), { from: "2026-09-07T03:00:00.000Z", to: null })).toBe(true);
  });

  it("busca en el nombre del contacto y en el preview", () => {
    expect(matchesInboxRow(fila(), filtros({ search: "ana" }), SIN_RANGO)).toBe(true);
    expect(matchesInboxRow(fila(), filtros({ search: "info" }), SIN_RANGO)).toBe(true);
    expect(matchesInboxRow(fila(), filtros({ search: "zzz" }), SIN_RANGO)).toBe(false);
  });

  it("la busqueda no distingue mayusculas", () => {
    expect(matchesInboxRow(fila(), filtros({ search: "GOMEZ" }), SIN_RANGO)).toBe(true);
  });

  it("un contacto sin nombre no rompe la busqueda", () => {
    const row = fila({ contacts: null, last_message_preview: null });
    expect(matchesInboxRow(row, filtros({ search: "ana" }), SIN_RANGO)).toBe(false);
  });

  it("las categorias se combinan con AND", () => {
    const f = filtros({ status: "open", platforms: ["whatsapp"] });
    expect(matchesInboxRow(fila({ platform: "instagram" }), f, SIN_RANGO)).toBe(false);
  });

  it("el email filtra como cualquier otro canal (F64)", () => {
    // El email entra por las mismas tablas: no necesita un filtro propio,
    // y tenerlo seria una segunda bandeja adentro de la bandeja.
    const soloEmail = filtros({ platforms: ["email"] });

    expect(matchesInboxRow(fila({ platform: "email" }), soloEmail, SIN_RANGO)).toBe(true);
    expect(matchesInboxRow(fila({ platform: "instagram" }), soloEmail, SIN_RANGO)).toBe(false);
  });

  it("sin filtro de red, las conversaciones de email aparecen con las demas", () => {
    expect(matchesInboxRow(fila({ platform: "email" }), filtros({}), SIN_RANGO)).toBe(true);
  });
});

describe("statusForQuery", () => {
  it("'all' significa no filtrar", () => {
    expect(statusForQuery("all")).toBeNull();
  });

  it("el resto va tal cual a la consulta", () => {
    expect(statusForQuery("snoozed")).toBe("snoozed");
  });
});

describe("el filtro 'Necesita humano' (F11)", () => {
  it("cuenta como un filtro activo", () => {
    expect(countActiveFilters({ ...EMPTY_INBOX_FILTERS, needsHuman: true })).toBe(1);
  });

  it("deja pasar solo las escaladas", () => {
    const filters = { ...EMPTY_INBOX_FILTERS, needsHuman: true };
    const range = { from: null, to: null };

    expect(matchesInboxRow(fila({ needs_human: true }), filters, range)).toBe(true);
    expect(matchesInboxRow(fila({ needs_human: false }), filters, range)).toBe(false);
    expect(matchesInboxRow(fila(), filters, range)).toBe(false);
  });

  it("sin el filtro puesto, una escalada se sigue viendo como cualquier otra", () => {
    expect(matchesInboxRow(fila({ needs_human: true }), EMPTY_INBOX_FILTERS, { from: null, to: null })).toBe(true);
  });

  it("es distinto del filtro de error del agente: ahi fallo, aca decidio no responder", () => {
    const range = { from: null, to: null };
    const soloEscaladas = { ...EMPTY_INBOX_FILTERS, needsHuman: true };
    const soloErrores = { ...EMPTY_INBOX_FILTERS, agentError: true };

    const escalada = fila({ needs_human: true, last_agent_error_at: null });
    expect(matchesInboxRow(escalada, soloEscaladas, range)).toBe(true);
    expect(matchesInboxRow(escalada, soloErrores, range)).toBe(false);
  });
});

describe("filtro por cuenta (channelIds)", () => {
  it("una categoria multi-valor cuenta como un filtro", () => {
    expect(countActiveFilters(filtros({ channelIds: ["c1", "c2"] }))).toBe(1);
  });

  it("una fila entra solo si es de una de las cuentas elegidas", () => {
    const f = filtros({ channelIds: ["c1"] });
    expect(matchesInboxRow(fila({ channel_id: "c1" }), f, SIN_RANGO)).toBe(true);
    expect(matchesInboxRow(fila({ channel_id: "c2" }), f, SIN_RANGO)).toBe(false);
  });

  it("una fila sin cuenta conocida no cumple un filtro de cuentas", () => {
    const f = filtros({ channelIds: ["c1"] });
    expect(matchesInboxRow(fila({ channel_id: null }), f, SIN_RANGO)).toBe(false);
    expect(matchesInboxRow(fila(), f, SIN_RANGO)).toBe(false);
  });

  it("sin filtro de cuentas no mira la cuenta", () => {
    expect(matchesInboxRow(fila({ channel_id: "cualquiera" }), filtros(), SIN_RANGO)).toBe(true);
  });

  it("cuenta y red juntas: tiene que cumplir las dos", () => {
    const f = filtros({ channelIds: ["c1"], platforms: ["whatsapp"] });
    expect(matchesInboxRow(fila({ channel_id: "c1", platform: "instagram" }), f, SIN_RANGO)).toBe(false);
    expect(matchesInboxRow(fila({ channel_id: "c1", platform: "whatsapp" }), f, SIN_RANGO)).toBe(true);
  });
});

describe("Sin identificar (00296)", () => {
  it("cuenta como un filtro y lo tiene que resolver el servidor", () => {
    const filters = { ...EMPTY_INBOX_FILTERS, onlyUnidentified: true };
    expect(countActiveFilters(filters)).toBe(1);
    expect(needsServerToFilter(filters)).toBe(true);
  });

  it("sin el filtro no cuenta: ocultarlas es lo normal, no un filtro puesto", () => {
    expect(countActiveFilters(EMPTY_INBOX_FILTERS)).toBe(0);
    expect(needsServerToFilter(EMPTY_INBOX_FILTERS)).toBe(false);
  });
});
