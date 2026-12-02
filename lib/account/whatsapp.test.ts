import { describe, expect, it } from "vitest";
import { profileWhatsapp } from "./whatsapp";

describe("profileWhatsapp", () => {
  it("con «es el mismo teléfono», usa el teléfono", () => {
    expect(profileWhatsapp({ phone: "+5491100000000", whatsapp_phone: "+5491199999999", whatsapp_same_as_phone: true })).toBe("+5491100000000");
  });

  it("si no, usa el WhatsApp aparte", () => {
    expect(profileWhatsapp({ phone: "+5491100000000", whatsapp_phone: "+5491199999999", whatsapp_same_as_phone: false })).toBe("+5491199999999");
  });

  it("sin perfil o sin número, null", () => {
    expect(profileWhatsapp(null)).toBeNull();
    expect(profileWhatsapp(undefined)).toBeNull();
    expect(profileWhatsapp({ phone: null, whatsapp_same_as_phone: true })).toBeNull();
    expect(profileWhatsapp({ phone: "+5491100000000", whatsapp_phone: "  ", whatsapp_same_as_phone: false })).toBeNull();
  });
});
