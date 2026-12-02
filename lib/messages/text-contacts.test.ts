import { describe, expect, it } from "vitest";
import { findContactDetails, splitContactDetails } from "./text-contacts";

const joined = (text: string) =>
  splitContactDetails(text)
    .map((s) => s.value)
    .join("");

describe("splitContactDetails", () => {
  it("encuentra el email de un mensaje con saludo antes", () => {
    const text = "A tope\n\nnombre.apellido@gmail.com";
    expect(findContactDetails(text)).toEqual([
      { type: "email", value: "nombre.apellido@gmail.com", normalized: "nombre.apellido@gmail.com" },
    ]);
    expect(joined(text)).toBe(text);
  });

  it("pasa el email a minúsculas y le saca el punto final de la oración", () => {
    expect(findContactDetails("Mi correo es Ana.Perez@Empresa.COM.")).toEqual([
      { type: "email", value: "Ana.Perez@Empresa.COM", normalized: "ana.perez@empresa.com" },
    ]);
  });

  it("no toma horas ni rangos de horas", () => {
    expect(findContactDetails("Entre 10:30-12:00, podés?\n\nA las 3pm no puedo.")).toEqual([]);
    expect(findContactDetails("A las 11:15 puedo si")).toEqual([]);
  });

  it("un teléfono con código de país se normaliza", () => {
    expect(findContactDetails("Escribime al +506 8888 8888 por favor")).toEqual([
      { type: "phone", value: "+506 8888 8888", normalized: "+50688888888", needsCountry: false },
    ]);
    expect(findContactDetails("0054 9 11 2233 4455")[0]).toMatchObject({ normalized: "+5491122334455", needsCountry: false });
  });

  it("un teléfono sin código de país pide el país", () => {
    expect(findContactDetails("mi cel 8888-8888")).toEqual([
      { type: "phone", value: "8888-8888", normalized: null, needsCountry: true },
    ]);
    expect(findContactDetails("(011) 4555-1234")[0]).toMatchObject({ value: "(011) 4555-1234", needsCountry: true });
  });

  it("le saca un paréntesis de cierre que no es del número", () => {
    const text = "(llamame al 8888 8888)";
    expect(findContactDetails(text)[0]).toMatchObject({ value: "8888 8888" });
    expect(joined(text)).toBe(text);
  });

  it("no toma fechas, montos ni números con separador de miles", () => {
    expect(findContactDetails("el 2026-12-02 o el 02/12/2026")).toEqual([]);
    expect(findContactDetails("cuesta $ 1.500.000 o 12.000.000")).toEqual([]);
    expect(findContactDetails("son 25000000 colones")).toEqual([]);
    expect(findContactDetails("USD 15000000")).toEqual([]);
  });

  it("no toma números pegados a letras ni números cortos", () => {
    expect(findContactDetails("pedido AB12345678 y código 1234567")).toEqual([]);
    expect(findContactDetails("el 50%")).toEqual([]);
  });

  it("un número adentro de un email no se ofrece como teléfono", () => {
    expect(findContactDetails("juan12345678@gmail.com")).toEqual([
      { type: "email", value: "juan12345678@gmail.com", normalized: "juan12345678@gmail.com" },
    ]);
  });

  it("varios datos en un mismo mensaje, y unir los pedazos da el texto original", () => {
    const text = "Email: a@b.co, tel +54 9 11 2233-4455 y otro 8888 8888.\nGracias";
    expect(findContactDetails(text).map((d) => d.type)).toEqual(["email", "phone", "phone"]);
    expect(joined(text)).toBe(text);
  });

  it("un teléfono en otra línea no se pega al de arriba", () => {
    const details = findContactDetails("8888 8888\n7777 7777");
    expect(details.map((d) => d.value)).toEqual(["8888 8888", "7777 7777"]);
  });

  it("texto vacío o sin datos", () => {
    expect(splitContactDetails("")).toEqual([]);
    expect(splitContactDetails(null)).toEqual([]);
    expect(splitContactDetails("hola")).toEqual([{ type: "text", value: "hola" }]);
  });
});
