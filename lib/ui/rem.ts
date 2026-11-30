/**
 * Una medida de diseño en px pasada a rem (30/11/2026, pantallas grandes).
 *
 * En monitores grandes la letra base de `html` crece (`app/globals.css`, «La escala de los monitores grandes»): lo que
 * está en rem crece con ella y lo que está en px no. Un `style={{ height: 107 }}` de React es px y no crece; con
 * `rem(107)` mide 107 px en una pantalla normal y lo mismo escalado en una grande, igual que el resto.
 */
export function rem(px: number): string {
  return `${+(px / 16).toFixed(4)}rem`;
}
