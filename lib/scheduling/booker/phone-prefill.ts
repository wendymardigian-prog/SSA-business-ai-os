/**
 * El teléfono que llega precargado a la agenda (`?phone=` de un formulario, un link o el embed), PURO.
 *
 * Llega completo (`+50688887777`) y el campo de la agenda tiene el país aparte. Si se pusiera entero en la casilla,
 * el «+506» se ve dos veces, y quien borra el «+» para corregirlo termina guardando `+506506…`. Por eso se separa
 * en país + número con la misma regla de los demás campos de teléfono (`splitPhone`).
 *
 * El selector de la agenda no tiene «Otro»: un número de un país que no está en la lista queda entero, con su +,
 * y el país por defecto (lo que hacía antes). Se guarda igual de bien: lo que empieza con + se toma completo.
 */
import { OTHER_COUNTRY, splitPhone } from "@/lib/phone-input";

export function prefilledPhone(phone: string | null | undefined, defaultCountry: string): { country: string; number: string } {
  const raw = (phone ?? "").trim();
  if (!raw) return { country: defaultCountry, number: "" };
  const parts = splitPhone(raw, defaultCountry);
  if (parts.country === OTHER_COUNTRY) return { country: defaultCountry, number: raw };
  return parts;
}
