/**
 * Los datos que el editor de «Después de enviar» pide al servidor («Probar caminos»). Tipos aparte del
 * archivo `"use server"` (ahí todo lo exportado tiene que ser una función asincrónica).
 */

/** Un evento que se puede elegir como destino (activo u oculto, con su dueño activo). */
export interface EndEventOption {
  id: string;
  /** «Llamada de consultoría A · 30 min» (+ quién atiende si hay varios, + «oculto»). */
  label: string;
  /** El título del evento, para «Te estamos llevando a elegir día y hora…». */
  name: string;
  /** El link público del evento. */
  url: string;
  hidden: boolean;
  /** Las claves de las preguntas de su formulario de reserva (sin name, email ni phone). */
  questionKeys: string[];
}

/** Una respuesta recibida para «Probar caminos». */
export interface EndTestResponse {
  id: string;
  label: string;
}

/** Lo que hace falta de una respuesta para saber qué camino toma (lo que la persona ya puede ver). */
export interface EndTestSubmission {
  answers: Record<string, { value?: unknown } | undefined>;
  attribution: Record<string, unknown>;
  score: number | null;
  number: number | null;
  contactIsNew: boolean | null;
  contact: { name: string | null; email: string | null; phone: string | null } | null;
}
