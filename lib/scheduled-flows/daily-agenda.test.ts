import { describe, expect, it } from "vitest";
import {
  agendaDayRange,
  agendaLeadName,
  agendaLine,
  agendaVariables,
  dailyAgendaFireKey,
  dailyAgendaProblems,
  dailyAgendaSchedule,
  DAILY_AGENDA_NO_TIME_PROBLEM,
  DAILY_AGENDA_NO_WEEKDAYS_PROBLEM,
  groupAgendaByHost,
  parseDailyAgendaConfig,
  type AgendaBooking,
} from "./daily-agenda";
import { nextOccurrence } from "./schedule";

const CR = "America/Costa_Rica"; // UTC-6, sin horario de verano
const A1 = "11111111-1111-4111-8111-111111111111";
const A2 = "22222222-2222-4222-8222-222222222222";

const booking = (over: Partial<AgendaBooking>): AgendaBooking => ({
  id: "b",
  hostUserId: "u-1",
  startAt: "2026-12-04T13:00:00.000Z",
  hostTimezone: null,
  areaId: A1,
  contactName: "Lead Uno",
  bookerName: "Lead Uno",
  contactPhone: "+573000000000",
  bookerPhone: null,
  ...over,
});

describe("config", () => {
  it("lee con tolerancia: hoy por defecto, solo uuids, horario diario o semanal", () => {
    const c = parseDailyAgendaConfig({ time: "20:00", day: "tomorrow", areaIds: [A1, "x", A1], memberIds: "nope" });
    expect(c.day).toBe("tomorrow");
    expect(c.areaIds).toEqual([A1]);
    expect(c.memberIds).toEqual([]);
    expect(c.schedule.repeat).toBe("daily");
    expect(parseDailyAgendaConfig({}).day).toBe("today");
    expect(dailyAgendaSchedule({ repeat: "monthly", time: "08:00" }).repeat).toBe("daily");
    expect(dailyAgendaSchedule({ repeat: "weekly", weekdays: [1, 3], time: "08:00" }).repeat).toBe("weekly");
  });

  it("pide la hora y, si es semanal, los días", () => {
    expect(dailyAgendaProblems({ repeat: "daily" })).toEqual([DAILY_AGENDA_NO_TIME_PROBLEM]);
    expect(dailyAgendaProblems({ repeat: "weekly", time: "08:00" })).toEqual([DAILY_AGENDA_NO_WEEKDAYS_PROBLEM]);
    expect(dailyAgendaProblems({ repeat: "daily", time: "08:00" })).toEqual([]);
  });

  it("el horario normalizado se agenda todos los días", () => {
    const next = nextOccurrence(dailyAgendaSchedule({ time: "20:00" }), new Date("2026-12-03T20:00:00.000Z"), CR);
    expect(next?.toISOString()).toBe("2026-12-04T02:00:00.000Z");
  });
});

describe("agendaDayRange", () => {
  it("mañana, en la zona del negocio", () => {
    // Jueves 3/12 a las 20 en Costa Rica = viernes 4/12 02:00 UTC.
    const r = agendaDayRange(new Date("2026-12-04T02:00:00.000Z"), "tomorrow", CR);
    expect(r.iso).toBe("2026-12-04");
    expect(r.label).toBe("viernes 4/12");
    expect(r.start.toISOString()).toBe("2026-12-04T06:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-12-05T06:00:00.000Z");
  });

  it("hoy, y el cambio de mes", () => {
    const r = agendaDayRange(new Date("2026-11-30T14:00:00.000Z"), "tomorrow", CR);
    expect(r.iso).toBe("2026-12-01");
    expect(agendaDayRange(new Date("2026-11-30T14:00:00.000Z"), "today", CR).iso).toBe("2026-11-30");
  });
});

describe("groupAgendaByHost", () => {
  const team = new Set(["u-1", "u-2"]);
  const list = [
    booking({ id: "b2", startAt: "2026-12-04T19:00:00.000Z" }),
    booking({ id: "b1", startAt: "2026-12-04T13:00:00.000Z" }),
    booking({ id: "b3", hostUserId: "u-2", areaId: A2 }),
    booking({ id: "b4", hostUserId: "u-gone" }),
  ];

  it("agrupa por persona, ordena por hora y deja afuera a quien ya no está en el equipo", () => {
    const g = groupAgendaByHost(list, { areaIds: [], memberIds: [], teamIds: team });
    expect([...g.keys()].sort()).toEqual(["u-1", "u-2"]);
    expect(g.get("u-1")!.map((b) => b.id)).toEqual(["b1", "b2"]);
  });

  it("filtra por área y por persona, sin dejar listas vacías", () => {
    expect([...groupAgendaByHost(list, { areaIds: [A2], memberIds: [], teamIds: team }).keys()]).toEqual(["u-2"]);
    expect([...groupAgendaByHost(list, { areaIds: [], memberIds: ["u-1"], teamIds: team }).keys()]).toEqual(["u-1"]);
    expect(groupAgendaByHost([booking({ areaId: null })], { areaIds: [A1], memberIds: [], teamIds: team }).size).toBe(0);
  });
});

describe("cada línea", () => {
  it("nombre, hora en la zona de quien atiende y link a WhatsApp", () => {
    expect(agendaLine(1, booking({}), CR)).toBe("1. Lead Uno — 7:00 a. m.\nhttps://wa.me/573000000000");
  });

  it("la zona guardada en la reunión gana a la de la persona", () => {
    expect(agendaLine(2, booking({ hostTimezone: "America/Argentina/Buenos_Aires" }), CR)).toMatch(/^2\. Lead Uno — 10:00 a\. m\./);
  });

  it("sin teléfono va sin link; con @lid también", () => {
    expect(agendaLine(1, booking({ contactPhone: null }), CR)).toBe("1. Lead Uno — 7:00 a. m.");
    expect(agendaLine(1, booking({ contactPhone: "123456789012345@lid" }), CR)).toBe("1. Lead Uno — 7:00 a. m.");
  });

  it("si el nombre del contacto es un relleno, usa el que escribió al agendar", () => {
    expect(agendaLeadName({ contactName: "17841400000000000", bookerName: "Lead Dos" })).toBe("Lead Dos");
    expect(agendaLeadName({ contactName: "", bookerName: "" })).toBe("Sin nombre");
  });
});

describe("agendaVariables", () => {
  it("arma member.* y agenda.*", () => {
    const member = { userId: "u-1", name: "Ana Test", email: "i@example.com", whatsapp: null, timezone: CR };
    const day = agendaDayRange(new Date("2026-12-04T02:00:00.000Z"), "tomorrow", CR);
    const v = agendaVariables(member, [booking({ id: "b1" }), booking({ id: "b2", contactName: "Lead Dos", startAt: "2026-12-04T19:00:00.000Z", contactPhone: "+50600000000" })], day) as {
      member: Record<string, unknown>;
      agenda: Record<string, unknown>;
    };
    expect(v.member).toEqual({ name: "Ana Test", email: "i@example.com", whatsapp: "" });
    expect(v.agenda.count).toBe(2);
    expect(v.agenda.date).toBe("viernes 4/12");
    expect(v.agenda.first_time).toBe("7:00 a. m.");
    expect(v.agenda.list).toBe("1. Lead Uno — 7:00 a. m.\nhttps://wa.me/573000000000\n\n2. Lead Dos — 1:00 p. m.\nhttps://wa.me/50600000000");
  });

  it("la clave del disparo es por persona", () => {
    expect(dailyAgendaFireKey(new Date("2026-12-04T02:00:00.000Z"), "u-1")).toBe("agenda:2026-12-04T02:00:00.000Z:u-1");
  });
});
