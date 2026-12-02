import { describe, expect, it } from "vitest";
import { defaultPhoneCountryFor, detailSaveOptions } from "./detail-target";

describe("detailSaveOptions", () => {
  it("con el campo principal vacío, va ahí", () => {
    expect(detailSaveOptions("email", "a@b.co", {})).toEqual({
      kind: "options",
      options: [{ field: "email", label: "Guardar en el contacto" }],
    });
    expect(detailSaveOptions("phone", "+50688888888", { phone: null })).toEqual({
      kind: "options",
      options: [{ field: "phone", label: "Guardar en el contacto" }],
    });
  });

  it("si ya está guardado (en el principal o el secundario), no ofrece nada", () => {
    expect(detailSaveOptions("email", "A@B.co", { email: "a@b.co" })).toEqual({ kind: "already_saved", field: "email" });
    expect(detailSaveOptions("email", "x@y.co", { email: "a@b.co", secondary_email: "x@y.co" })).toEqual({
      kind: "already_saved",
      field: "secondary_email",
    });
    expect(detailSaveOptions("phone", "+506 8888-8888", { phone: "+50688888888" })).toEqual({ kind: "already_saved", field: "phone" });
    expect(detailSaveOptions("phone", "+50677777777", { phone: "+50688888888", whatsapp_phone: "+50677777777" })).toEqual({
      kind: "already_saved",
      field: "whatsapp_phone",
    });
  });

  it("con otro valor en el principal, ofrece secundario o reemplazar", () => {
    expect(detailSaveOptions("email", "nuevo@b.co", { email: "viejo@b.co" })).toEqual({
      kind: "options",
      options: [
        { field: "secondary_email", label: "Guardar como email secundario" },
        { field: "email", label: "Reemplazar el principal" },
      ],
    });
  });

  it("si el secundario también está ocupado, lo avisa en la opción", () => {
    const plan = detailSaveOptions("phone", "+50611111111", { phone: "+50688888888", whatsapp_phone: "+50677777777" });
    expect(plan).toEqual({
      kind: "options",
      options: [
        { field: "whatsapp_phone", label: "Guardar como WhatsApp (reemplaza el actual)" },
        { field: "phone", label: "Reemplazar el principal" },
      ],
    });
  });
});

describe("defaultPhoneCountryFor", () => {
  const helpers = {
    countryOfPhone: (phone: string) => (phone.startsWith("+54") ? "AR" : phone.startsWith("+506") ? "CR" : null),
    countries: [
      { code: "CR", label: "Costa Rica" },
      { code: "AR", label: "Argentina" },
      { code: "MX", label: "México" },
    ],
    countryFromTimezone: (tz: string | null | undefined) => (tz === "America/Mexico_City" ? "MX" : undefined),
  };

  it("usa el país del teléfono que ya tiene", () => {
    expect(defaultPhoneCountryFor({ phone: "+5491122334455", country: "México" }, helpers)).toBe("AR");
  });
  it("si no, el país de la ficha, por nombre (sin acentos) o código", () => {
    expect(defaultPhoneCountryFor({ country: "mexico" }, helpers)).toBe("MX");
    expect(defaultPhoneCountryFor({ country: "cr" }, helpers)).toBe("CR");
  });
  it("si no, la zona horaria; y si nada sirve, undefined", () => {
    expect(defaultPhoneCountryFor({ timezone: "America/Mexico_City" }, helpers)).toBe("MX");
    expect(defaultPhoneCountryFor({ country: "Narnia" }, helpers)).toBeUndefined();
  });
});
