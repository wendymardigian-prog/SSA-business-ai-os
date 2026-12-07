import { describe, expect, it } from "vitest";
import { prefilledPhone } from "./phone-prefill";
import { normalizePhoneWithCountry } from "@/lib/scheduling/phone-countries";

describe("prefilledPhone (el teléfono precargado en la agenda)", () => {
  it("separa el país del número: el +506 no se ve dos veces", () => {
    expect(prefilledPhone("+50688887777", "CR")).toEqual({ country: "CR", number: "88887777" });
  });

  it("toma el país del número aunque la agenda tenga otro por defecto", () => {
    expect(prefilledPhone("+5215512345678", "CR")).toEqual({ country: "MX", number: "15512345678" });
  });

  it("sin teléfono, el país por defecto y la casilla vacía", () => {
    expect(prefilledPhone(undefined, "CR")).toEqual({ country: "CR", number: "" });
    expect(prefilledPhone("  ", "CR")).toEqual({ country: "CR", number: "" });
  });

  it("un número sin + queda como vino, con el país por defecto", () => {
    expect(prefilledPhone("88887777", "CR")).toEqual({ country: "CR", number: "88887777" });
  });

  it("un país que no está en el selector queda entero, con su +", () => {
    const out = prefilledPhone("+99912345678", "CR");
    expect(out.country).toBe("CR");
    expect(out.number).toBe("+99912345678");
  });

  it("lo que se guarda es el mismo número que llegó", () => {
    for (const phone of ["+50688887777", "+5215512345678", "+99912345678"]) {
      expect(normalizePhoneWithCountry(prefilledPhone(phone, "CR"), "CR")).toBe(phone);
    }
  });

  it("borrar el + ya no duplica el código: la casilla no lo trae", () => {
    const { number } = prefilledPhone("+50688887777", "CR");
    expect(number.startsWith("+")).toBe(false);
    expect(normalizePhoneWithCountry({ country: "CR", number }, "CR")).toBe("+50688887777");
  });
});
