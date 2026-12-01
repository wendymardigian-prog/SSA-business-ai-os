// @plantilla-quitar(servicios)
/**
 * Una ruta de Storage que el portal pide abrir o subir, revisada ANTES de llegar al cliente de Storage (revisión de
 * seguridad del 1/12/2026). El cliente arma la URL sin codificar la ruta y `fetch` normaliza los segmentos «..» (también
 * los codificados, `%2e%2e`): una ruta así llegaría a OTRO bucket con la llave de servicio. La base ya valida las rutas
 * que manda el estudiante (`app_servicio_portal.safe_object_path`, 00542); esto es la segunda barrera y frena solo lo que
 * puede salir de la carpeta (`%`, `\`, `?`, `#`, segmentos vacíos, «.» y «..»), así un archivo viejo con un nombre raro
 * (espacios, tildes) se sigue abriendo.
 */
export function safeStoragePath(path: unknown): path is string {
  if (typeof path !== "string" || path.length === 0 || path.length > 500) return false;
  if (/[%\\?#\u0000-\u001f]/.test(path)) return false;
  return path.split("/").every((seg) => seg !== "" && seg !== "." && seg !== "..");
}
