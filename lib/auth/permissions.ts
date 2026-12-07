/**
 * El catalogo de permisos (F68).
 *
 * Hasta acá un permiso era `role === "admin"`: o podías todo o casi nada.
 * Eso alcanza con tres personas, y deja de alcanzar cuando hay alguien que
 * tiene que ver los dashboards pero no tocar las integraciones, o alguien
 * que edita contenido pero no lo publica.
 *
 * Dos decisiones que sostienen el archivo:
 *
 * 1. **Los permisos de Member son EXACTAMENTE los de hoy.** Están escritos
 *    abajo derivados de la caracterización (`member-baseline.test.ts`), no
 *    de lo que parecería razonable. Un rol de sistema que cambia de
 *    comportamiento al refactorizar es un permiso que alguien pierde o gana
 *    sin que nadie lo decida.
 * 2. **Owner y Admin se diferencian en las claves solo-Owner** (`ownerOnly`):
 *    quitar personas del equipo (`team.remove`) y transferir la propiedad del
 *    workspace (`workspace.transfer`). Todo lo demás lo puede un Admin.
 *
 * Modulo puro: no sabe de Supabase. Los guards lo consultan; la base tiene
 * su propia copia de la parte que le toca (`has_permission`).
 */

import { parseCallAreas } from "@/lib/auth/call-areas"; // @plantilla-quitar(llamadas)
import { ALL_CHANNELS, hasAnyChannel, MEMBER_CHANNELS, parseChannels, type ChannelsConfig } from "./channel-permissions";

export const PERMISSION_MODULES = [
  "dashboards",
  "social",
  "inbox",
  "contacts",
  "flows",
  "templates",
  "agents",
  "knowledge",
  "content",
  "designer", // @plantilla-quitar(disenador)
  "scheduling",
  "calls", // @plantilla-quitar(llamadas)
  "forms", // @plantilla-quitar(formularios)
  "sales", // @plantilla-quitar(ventas)
  // @plantilla-sin(ventas): "catalogo",
  "finance", // @plantilla-quitar(finanzas)
  "commissions", // @plantilla-quitar(comisiones)
  "tasks", // @plantilla-quitar(tareas)
  "services", // @plantilla-quitar(servicios)
  "integrations",
  "team",
  "settings",
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];

/** Como se llama cada grupo en la pantalla de roles (los grupos del plano, §9.1). */
export const MODULE_LABELS: Record<PermissionModule, string> = {
  dashboards: "Dashboards",
  social: "Social",
  inbox: "Bandeja",
  contacts: "Contactos",
  flows: "Automatizaciones",
  templates: "Banca de recursos",
  agents: "Agente de IA",
  knowledge: "Base de conocimiento",
  content: "Contenido",
  designer: "Diseñador IA", // @plantilla-quitar(disenador)
  scheduling: "Agenda",
  calls: "Grabaciones", // @plantilla-quitar(llamadas)
  forms: "Formularios", // @plantilla-quitar(formularios)
  sales: "Ventas", // @plantilla-quitar(ventas)
  // @plantilla-sin(ventas): catalogo: "Catálogo",
  finance: "Finanzas", // @plantilla-quitar(finanzas)
  commissions: "Comisiones", // @plantilla-quitar(comisiones)
  tasks: "Tareas", // @plantilla-quitar(tareas)
  services: "Servicios y portal", // @plantilla-quitar(servicios)
  integrations: "Integraciones",
  team: "Equipo",
  settings: "Configuración",
};

export interface PermissionDefinition {
  key: string;
  module: PermissionModule;
  label: string;
  /** Que implica de verdad, en una linea. */
  description: string;
  /** Reservada para una fase futura: existe en el catalogo pero la pantalla no la muestra. */
  reserved?: boolean;
  /** Solo la tiene el Owner: ni el Admin ni un rol personalizado. */
  ownerOnly?: boolean;
}

/**
 * Todas las claves, con su etiqueta en castellano.
 *
 * La etiqueta importa tanto como la clave: la pantalla de roles la muestra
 * tal cual, y "contacts.merge" no le dice nada a nadie.
 *
 * Son 137 claves; 135 visibles (dos estan reservadas). Las 13 de «Eliminar …» (Papelera, 00410) son de Owner y Admin. La bandeja no tiene claves: se da por
 * cuenta conectada (`channels`, 00249). Cada clave nueva se suma
 * aca, en la pantalla, en el guard, en la RLS y en `catalog-usage.test.ts` en el
 * MISMO cambio (ver `docs/roles.md`, "Como sumar una clave nueva").
 */
export const PERMISSION_KEYS: PermissionDefinition[] = [
  // ── Dashboards ──────────────────────────────────────────────────────────
  { key: "dashboards.general.view", module: "dashboards", label: "Ver el dashboard General", description: "El embudo del negocio de punta a punta: contactos, agendas, cierres, facturación y cobranza. Incluye los montos." }, // @plantilla-quitar(ventas)
  { key: "dashboards.chat.view", module: "dashboards", label: "Ver el dashboard de chat", description: "Cuánto se responde, qué tan rápido y quién." },
  { key: "dashboards.content.view", module: "dashboards", label: "Ver el dashboard de contenido", description: "Seguidores, alcance y engagement de lo que se publica." },
  { key: "dashboards.ads.view", module: "dashboards", label: "Ver el dashboard de anuncios", description: "Gasto, clics y leads de Meta Ads. Incluye los montos." },
  { key: "dashboards.agenda.view", module: "dashboards", label: "Ver el dashboard de agenda", description: "Reuniones agendadas, quién las pide y de dónde vienen. Se ven solo las que el alcance de agenda permite." },
  { key: "dashboards.unified.view", module: "dashboards", label: "Ver el dashboard unificado", description: "Lo orgánico y lo pago del mismo período, uno al lado del otro." },

  // ── Social ──────────────────────────────────────────────────────────────
  { key: "social.view", module: "social", label: "Ver la página Social", description: "El perfil de cada red y sus publicaciones." },

  // ── Bandeja ─────────────────────────────────────────────────────────────
  // No tiene claves: se da POR CUENTA conectada, con su alcance y "puede responder"
  // (`RolePermissions.channels`, lib/auth/channel-permissions.ts, 00249). Las seis claves
  // `inbox.<red>.view/.reply` se retiraron (00250).

  // ── Contactos ───────────────────────────────────────────────────────────
  { key: "contacts.view", module: "contacts", label: "Ver contactos", description: "El alcance decide si ve todos o solo los suyos." },
  { key: "contacts.edit", module: "contacts", label: "Editar contactos", description: "Datos, etiquetas, campos y marca de no contactar." },
  { key: "contacts.import", module: "contacts", label: "Importar contactos", description: "Subir un CSV y ver el historial de importaciones." },
  { key: "contacts.delete", module: "contacts", label: "Borrar contactos", description: "Borrado suave, con 30 días de retención. También quita la marca de no contactar." },
  { key: "contacts.assign", module: "contacts", label: "Reasignar contactos", description: "Cambiar el setter, el vendedor o la persona a cargo de un contacto." },
  { key: "contacts.merge", module: "contacts", label: "Fusionar contactos", description: "Unir dos fichas en una. No se puede deshacer." },
  { key: "conversations.delete", module: "contacts", label: "Eliminar conversaciones", description: "Una conversación con todos sus mensajes, de las que ve. Va a la Papelera: se puede restaurar durante 30 días." },
  { key: "tags.manage", module: "contacts", label: "Administrar etiquetas", description: "Renombrar y borrar etiquetas, y definir las que apagan el agente o asignan." },
  { key: "custom_fields.manage", module: "contacts", label: "Administrar campos personalizados", description: "Crear, editar y borrar los campos de la ficha. Completar su valor es de «Editar contactos»." },
  { key: "contact_statuses.manage", module: "contacts", label: "Administrar estados del pipeline", description: "Crear, renombrar, ordenar y archivar los estados de setter y de vendedor. Cambiar el estado de un contacto es de «Editar contactos»." },
  { key: "assignment.manage", module: "contacts", label: "Administrar reglas de asignación", description: "Quién recibe cada lead nuevo." },

  // ── Automatizaciones ────────────────────────────────────────────────────
  { key: "flows.view", module: "flows", label: "Ver automatizaciones", description: "La lista y el contenido de cada flujo." },
  { key: "flows.edit", module: "flows", label: "Editar automatizaciones", description: "Crear, cambiar y borrar flujos y sus disparadores." },
  { key: "flows.publish", module: "flows", label: "Publicar automatizaciones", description: "Ponerlas a correr y volver a una versión anterior." },
  { key: "sequences.view", module: "flows", label: "Ver secuencias", description: "Las secuencias y quién está inscripto." },
  { key: "sequences.edit", module: "flows", label: "Editar secuencias", description: "Crear, cambiar y borrar secuencias, e inscribir contactos." },
  { key: "broadcasts.manage", module: "flows", label: "Enviar broadcasts", description: "Mensajes a muchos contactos a la vez." },
  { key: "webhooks.manage", module: "flows", label: "Administrar webhooks", description: "Crear y cambiar las direcciones que reciben datos de otros sistemas, y los flujos que arrancan con ellas." }, // @plantilla-quitar(webhooks)

  // La clave conserva su nombre de cuando eran plantillas: un rol que ya la
  // tenia marcada sigue teniendo sentido, y renombrarla dejaria la vieja
  // colgada en los jsonb de los roles (banca v2, F4).
  { key: "templates.manage", module: "templates", label: "Administrar la banca de recursos", description: "Crear, editar y borrar textos, audios, videos, imágenes, archivos y enlaces. Verlos y usarlos puede cualquiera." },

  // ── Agente de IA ────────────────────────────────────────────────────────
  { key: "agents.view", module: "agents", label: "Ver el agente", description: "Su configuración y lo que hizo." },
  { key: "agents.edit", module: "agents", label: "Editar el agente", description: "Prender, apagar y cambiar cómo responde." },
  { key: "ai_costs.view", module: "agents", label: "Ver los costos de IA", description: "Cuánto se gasta en modelos." },
  { key: "ai_tasks.manage", module: "agents", label: "Administrar las tareas de IA", description: "Instrucciones, modelo y criterios de las tareas en segundo plano: clasificar, resumir, transcribir, describir imágenes e indexar." },
  // Asistente del equipo (traído de RER, decisión de producto del 18/11/2026): Owner/Admin sí, Member no; se puede dar a
  // otros roles. El asistente solo hace lo que el rol de la persona permite y lo que escribe espera su aprobación.
  { key: "assistant.use", module: "agents", label: "Usar el asistente", description: "Hablar con el asistente del equipo y pedirle que busque o prepare cosas. Solo hace lo que tu rol permite y lo que escribe espera tu aprobación." },
  // Conector MCP (traído de RER, 25/11/2026): conectar Claude u otra app y hacer desde ahí todo lo que el rol permite
  // (docs/mcp.md). Se comprueba en cada pedido a /api/mcp y en el consentimiento. Owner y Admin lo tienen; el Member
  // de sistema no (se le puede dar a un rol personalizado).
  { key: "mcp.usar", module: "agents", label: "Usar el MCP", description: "Que Claude u otra app conectada por MCP vea datos y haga desde ahí todo lo que tu rol permite: consultar, crear, editar y configurar. La ayuda del conector (cómo funciona el sistema) la tiene todo el equipo." },
  { key: "ai_limits.manage", module: "agents", label: "Administrar topes y precios de IA", description: "Los topes de gasto, los avisos y los precios de cada modelo." },

  // ── Conocimiento ────────────────────────────────────────────────────────
  { key: "knowledge.view", module: "knowledge", label: "Ver la base de conocimiento", description: "Los documentos que lee el agente." },
  { key: "knowledge.edit", module: "knowledge", label: "Editar la base de conocimiento", description: "Subir y borrar documentos." },

  // ── Contenido ───────────────────────────────────────────────────────────
  { key: "content.view", module: "content", label: "Ver el tablero de contenido", description: "Las ideas y piezas del equipo." },
  { key: "content.create", module: "content", label: "Crear y editar piezas", description: "Las que creó o tiene asignadas, en cualquier estado." },
  { key: "content.approve", module: "content", label: "Aprobar y devolver piezas", description: "Decidir si una pieza pasa a programarse." },
  { key: "content.publish", module: "content", label: "Programar y publicar", description: "Lo que sale a las redes de verdad." },
  { key: "content.ai", module: "content", label: "Generar copy con IA", description: "Gasta del presupuesto de IA del negocio." },
  { key: "content.delete", module: "content", label: "Eliminar ideas y piezas", description: "Ideas y piezas de contenido. Una pieza programada primero se desprograma; una publicada no se baja de la red. Va a la Papelera: se puede restaurar durante 30 días." },

  // @plantilla-desde(disenador)
  // ── Diseñador IA ────────────────────────────────────────────────────────
  { key: "designer.view", module: "designer", label: "Ver diseños y plantillas", description: "Diseños, plantillas y sus generaciones." },
  { key: "designer.edit", module: "designer", label: "Crear y editar diseños", description: "Crear, editar, duplicar, archivar, exportar, usar la IA y mandar a Contenido." },
  { key: "designer.publish", module: "designer", label: "Publicar diseños", description: "Publicar, despublicar y permitir la descarga del link público." },
  { key: "designer.generate", module: "designer", label: "Generar desde plantillas", description: "Emitir para una persona o para varias, reintentar, volver a generar y anular." },
  { key: "designer.manage", module: "designer", label: "Administrar el Diseñador IA", description: "Estilos propios, fuentes subidas y borrar definitivamente un borrador sin uso." },
  // @plantilla-hasta(disenador)

  // ── Agenda (Etapa 4, §5) ────────────────────────────────────────────────
  { key: "scheduling.use", module: "scheduling", label: "Tener agenda propia", description: "Perfil, sus cuentas de Google Calendar, horarios, excepciones, tiempo fuera y eventos." },
  { key: "scheduling.manage_others", module: "scheduling", label: "Configurar agendas ajenas", description: "Perfil (salvo cuentas de Google), horarios y eventos de otras personas." },
  { key: "scheduling.team_events", module: "scheduling", label: "Crear eventos rotatorios", description: "Crear y editar los eventos rotatorios del negocio (reparten las reservas entre varias personas) y el usuario de agenda del negocio." },
  { key: "scheduling.manage_categories", module: "scheduling", label: "Administrar áreas y tipos de agenda", description: "Crear, renombrar, reordenar y archivar categorías." },
  { key: "bookings.view", module: "scheduling", label: "Ver agendas", description: "El alcance decide si ve todas o solo las que es anfitrión." },
  { key: "bookings.manage", module: "scheduling", label: "Gestionar agendas", description: "Cancelar, reagendar, marcar, editar y agendar a mano. Mismo alcance que ver." },
  { key: "bookings.delete", module: "scheduling", label: "Eliminar agendas", description: "Las agendas que ve, por ejemplo las de prueba. Una futura se saca del calendario sin avisarle al invitado (para avisar está Cancelar). Va a la Papelera: se puede restaurar durante 30 días." },

  // ── Llamadas (Fathom + analizador de llamadas) ────────────────────────── // @plantilla-quitar(llamadas)
  { key: "calls.view", module: "calls", label: "Ver las llamadas", description: "La lista, la ficha, el análisis y el dashboard, según el alcance. También conectar su propio Fathom e importar su historial." }, // @plantilla-quitar(llamadas)
  { key: "calls.edit", module: "calls", label: "Editar las llamadas", description: "Cambiar el tipo, vincular contacto y agenda, analizar, corregir, regenerar, resumir, mandar a Conocimiento e importar." }, // @plantilla-quitar(llamadas)
  { key: "calls.configure", module: "calls", label: "Configurar el análisis de llamadas", description: "Reglas, tipos, rúbrica, categorías y contexto del negocio de las tareas Clasificación y Análisis de llamadas." }, // @plantilla-quitar(llamadas)
  { key: "calls.delete", module: "calls", label: "Eliminar grabaciones", description: "Grabaciones que ve, una por una o todo lo importado de una conexión de Fathom. No vuelven a entrar al sincronizar. Va a la Papelera: se puede restaurar durante 30 días." }, // @plantilla-quitar(llamadas)

  // ── Formularios (personalizado, encuesta/NPS y contrato) ──────────────── // @plantilla-quitar(formularios)
  { key: "forms.view", module: "forms", label: "Ver formularios y respuestas", description: "La lista, el editor en solo lectura, las métricas y el panel de encuesta. De las respuestas, solo las de los contactos que puede ver." }, // @plantilla-quitar(formularios)
  { key: "forms.manage", module: "forms", label: "Crear y publicar formularios", description: "Crear, editar, duplicar, publicar, pausar y archivar; mapear a contacto; vincular respuestas a mano; marcar spam; reenviar la copia del contrato." }, // @plantilla-quitar(formularios)
  { key: "forms.delete", module: "forms", label: "Eliminar formularios", description: "Un formulario con sus versiones y respuestas. Uno con un contrato firmado no se elimina. Va a la Papelera: se puede restaurar durante 30 días." }, // @plantilla-quitar(formularios)
  { key: "forms.delete_responses", module: "forms", label: "Eliminar respuestas", description: "Respuestas de formularios que ve. El contacto que creó queda; una respuesta con un contrato firmado no se elimina. Va a la Papelera: se puede restaurar durante 30 días." }, // @plantilla-quitar(formularios)
  // Reportes de fin de dia (E10). Completar uno no necesita permiso: alcanza con estar en su // @plantilla-quitar(formularios)
  // audiencia. Cada persona ve siempre los suyos. La RLS lo lee en `can_view_eod_all` (00180). // @plantilla-quitar(formularios)
  { key: "eod.view_all", module: "forms", label: "Ver los reportes de fin de día de todo el equipo", description: "Los reportes ENVIADOS de todas las personas, sus totales y quién falta hoy. Los borradores ajenos no los ve nadie." }, // @plantilla-quitar(formularios)
  { key: "eod.delete", module: "forms", label: "Eliminar reportes de fin de día", description: "Reportes de fin de día de cualquier persona del equipo. Va a la Papelera: se puede restaurar durante 30 días." }, // @plantilla-quitar(formularios)

  // ── Ventas y pagos (Etapa 5, Fase 1) ──────────────────────────────────── // @plantilla-quitar(ventas)
  { key: "sales.view", module: "sales", label: "Ver las ventas", description: "La lista, la ficha, los pagos y el historial de cada venta, según el alcance." }, // @plantilla-quitar(ventas)
  { key: "sales.manage", module: "sales", label: "Cargar y editar ventas", description: "Cargar, editar y cancelar ventas; enviar el contrato. Pasar el tope de descuento exige alcance «todos»." }, // @plantilla-quitar(ventas)
  { key: "payments.manage", module: "sales", label: "Gestionar los pagos", description: "Cobrar, revertir un cobro, agregar una cuota, reprogramar, marcar incobrable y reembolsar." }, // @plantilla-quitar(ventas)
  { key: "sales.delete", module: "sales", label: "Eliminar ventas", description: "Una venta con sus pagos y comisiones, por ejemplo una duplicada o de prueba. No se elimina si tiene un contrato firmado o una comisión en un gasto. Va a la Papelera: se puede restaurar durante 30 días." }, // @plantilla-quitar(ventas)
  { key: "payments.delete", module: "sales", label: "Eliminar pagos", description: "Un pago con sus reembolsos y comisiones; la venta se recalcula. No se elimina si una comisión ya está en un gasto. Va a la Papelera: se puede restaurar durante 30 días." }, // @plantilla-quitar(ventas)
  { key: "products.manage", module: "sales", label: "Administrar productos", description: "El catálogo: productos, variantes, precios y estados." }, // @plantilla-quitar(ventas)
  { key: "products.delete", module: "sales", label: "Eliminar productos y variantes", description: "Un producto que nunca se vendió, con sus variantes, o una variante sin ventas ni servicios. Lo vendido se archiva. Va a la Papelera: se puede restaurar durante 30 días." }, // @plantilla-quitar(ventas)
  // @plantilla-sin(ventas): { key: "products.manage", module: "catalogo", label: "Administrar productos", description: "El catálogo: productos, variantes, precios y estados." },
  // Afiliados y links de producto (Servicios A1, bloque AF): son de BAIOS y viajan juntos.
  { key: "product_links.manage", module: "sales", label: "Administrar los links de los productos", description: "La tarjeta Links de cada producto: agregar, editar, activar y elegir los dos principales." }, // @plantilla-quitar(ventas)
  { key: "affiliates.use", module: "sales", label: "Usar mis links de afiliado", description: "Mis links: su código y los links de los productos para compartir, y sus referidos." }, // @plantilla-quitar(ventas)
  { key: "affiliates.assign", module: "sales", label: "Asignar afiliados a mano", description: "Asignar, cambiar o quitar el afiliado de un contacto o de una venta, con motivo." }, // @plantilla-quitar(ventas)
  { key: "affiliates.external", module: "sales", label: "Dar de alta afiliados externos", description: "Convertir un contacto en afiliado (con su código)." }, // @plantilla-quitar(ventas)
  { key: "affiliates.view_all", module: "sales", label: "Ver el resumen de afiliados", description: "Afiliados: el resumen por afiliado y producto, y la lista de afiliados." }, // @plantilla-quitar(ventas)
  { key: "affiliates.settings", module: "sales", label: "Reglas de afiliados", description: "Cuánto dura una asignación y qué pasa si entra otro afiliado." }, // @plantilla-quitar(ventas)
  { key: "sales.settings", module: "sales", label: "Configurar ventas y cobranza", description: "Métodos de pago, tope de descuento, días de gracia y los flujos de cobranza." }, // @plantilla-quitar(ventas)

  // ── Finanzas (Extra I) ────────────────────────────────────────────────── // @plantilla-quitar(finanzas)
  { key: "expenses.view", module: "finance", label: "Ver Finanzas", description: "Los gastos, comprobantes, recurrentes, proveedores y el panel de Finanzas, con los ingresos cobrados totales. Exportar a CSV." }, // @plantilla-quitar(finanzas)
  { key: "expenses.manage", module: "finance", label: "Administrar gastos", description: "Crear, editar, pagar, revertir y anular gastos; plantillas recurrentes; proveedores; categorías y gastos automáticos." }, // @plantilla-quitar(finanzas)
  { key: "expenses.delete", module: "finance", label: "Eliminar gastos", description: "Gastos cargados a mano y ajustes. Los automáticos se anulan, porque el sistema los volvería a crear. Va a la Papelera: se puede restaurar durante 30 días." }, // @plantilla-quitar(finanzas)

  // ── Comisiones (Extra I) ──────────────────────────────────────────────── // @plantilla-quitar(comisiones)
  { key: "commissions.view", module: "commissions", label: "Ver comisiones", description: "La lista de Comisiones y el detalle de cada una. El alcance decide si ve todas o solo las que tiene a su nombre." }, // @plantilla-quitar(comisiones)
  { key: "commissions.manage", module: "commissions", label: "Administrar comisiones", description: "Crear y editar reglas y roles de comisión, generar gastos de liquidación, asignar persona, anular y crear ajustes." }, // @plantilla-quitar(comisiones)
  { key: "commissions.edit", module: "commissions", label: "Editar una comisión a mano", description: "Cambiar el monto, la persona o el rol de una comisión pendiente y sin gasto, o anularla, con motivo." }, // @plantilla-quitar(comisiones)
  { key: "commissions.delete", module: "commissions", label: "Eliminar comisiones", description: "Comisiones que todavía no están en un gasto. Va a la Papelera: se puede restaurar durante 30 días." }, // @plantilla-quitar(comisiones)

  // ── Tareas (Extra A) ──────────────────────────────────────────────────── // @plantilla-quitar(tareas)
  { key: "tasks.view", module: "tasks", label: "Ver las tareas", description: "La tabla y el tablero de Tareas. El alcance decide si ve todas o solo las que creó, tiene a cargo o sigue." }, // @plantilla-quitar(tareas)
  { key: "tasks.edit", module: "tasks", label: "Crear y editar tareas", description: "Crear tareas, editarlas, completarlas, reasignarlas y agregar seguidores. Mismo alcance que ver." }, // @plantilla-quitar(tareas)
  { key: "tasks.delete", module: "tasks", label: "Borrar tareas", description: "Borrar tareas. Se borran de forma lógica: dejan de verse pero quedan en el historial." }, // @plantilla-quitar(tareas)

  // ── Servicios y portal (Servicios v12, Corrida A1) ───────────────────── // @plantilla-quitar(servicios)
  { key: "services.view", module: "services", label: "Ver los servicios", description: "Clientes, sus fichas y sus servicios. El alcance decide si ve todos o solo donde es responsable, setter o vendedor del contacto." }, // @plantilla-quitar(servicios)
  { key: "services.create", module: "services", label: "Crear servicios", description: "«+ Servicio» y «Crear servicio» desde Ventas, cuando la venta cumple la regla de su variante." }, // @plantilla-quitar(servicios)
  { key: "services.create_off_rule", module: "services", label: "Crear servicios fuera de la regla", description: "Crear un servicio desde una venta que no cumple la regla, con motivo." }, // @plantilla-quitar(servicios)
  { key: "services.confirm", module: "services", label: "Confirmar servicios", description: "Confirmar o descartar un servicio «Por confirmar»." }, // @plantilla-quitar(servicios)
  { key: "services.items", module: "services", label: "Tildar pasos del camino", description: "Completar y destildar pasos. El alcance decide si son todos o solo los que tiene a cargo." }, // @plantilla-quitar(servicios)
  { key: "services.change_phase", module: "services", label: "Cambiar de fase a mano", description: "Mover un servicio a otra fase y empezar el Reto desde la ficha." }, // @plantilla-quitar(servicios)
  { key: "services.pause", module: "services", label: "Pausar servicios", description: "Pausar y reanudar un servicio." }, // @plantilla-quitar(servicios)
  { key: "services.extend", module: "services", label: "Extender servicios", description: "Extender un servicio y revertir una extensión." }, // @plantilla-quitar(servicios)
  { key: "services.complete", module: "services", label: "Completar servicios", description: "Dar por completado un servicio a mano, con motivo." }, // @plantilla-quitar(servicios)
  { key: "services.cancel", module: "services", label: "Cancelar servicios", description: "Cancelar un servicio, con motivo. No se puede deshacer." }, // @plantilla-quitar(servicios)
  { key: "services.delete", module: "services", label: "Eliminar servicios", description: "Un servicio con todo su camino, accesos y alertas, por ejemplo uno de prueba. Va a la Papelera: se puede restaurar durante 30 días." }, // @plantilla-quitar(servicios)
  { key: "services.change_owner", module: "services", label: "Cambiar el responsable", description: "Cambiar el responsable de un servicio y reasignar en bloque." }, // @plantilla-quitar(servicios)
  { key: "services.import", module: "services", label: "Importar servicios", description: "Cargar servicios por CSV." }, // @plantilla-quitar(servicios)
  { key: "services.access", module: "services", label: "Accesos al portal de un servicio", description: "En la ficha del servicio: dar un acceso extra, extenderlo, quitarlo o darlo ahora, con motivo." }, // @plantilla-quitar(servicios)
  { key: "services.configure", module: "services", label: "Configurar el servicio de cada variante", description: "En Productos › variante: el camino del cliente, cuándo se crea o extiende el servicio, el responsable y la mora." }, // @plantilla-quitar(servicios)
  { key: "program.manage", module: "services", label: "Editar el contenido del programa", description: "Módulos, clases, actividades y evaluaciones, recursos, portadas, vistas previas, transcripciones, desbloqueo y cómo se ve; copiar a otro programa." }, // @plantilla-quitar(servicios)
  { key: "program.activate", module: "services", label: "Prender y apagar el contenido", description: "Activo / Inactivo de módulos, submódulos y clases, y archivarlos." }, // @plantilla-quitar(servicios)
  { key: "submissions.review", module: "services", label: "Revisar entregas", description: "Portal › Por revisar: revisar y calificar actividades. El alcance de los servicios decide si son todas o las de sus servicios." }, // @plantilla-quitar(servicios)
  { key: "portal.points", module: "services", label: "Puntos del programa", description: "Portal › programa › Puntos: prenderlos, valores, topes, niveles y ranking, «Calcular lo ya hecho» y sumar o restar puntos a un estudiante." }, // @plantilla-quitar(servicios)
  { key: "live_sessions.manage", module: "services", label: "Sesiones en vivo del programa", description: "Portal › programa › Calendario: las sesiones, sus fechas (cancelar, mover) y sus grabaciones." }, // @plantilla-quitar(servicios)
  { key: "attendance.manage", module: "services", label: "Marcar asistencias", description: "Marcar y quitar asistencias a una sesión en vivo, con motivo." }, // @plantilla-quitar(servicios)
  { key: "recordings.to_portal", module: "services", label: "Grabaciones al portal", description: "En Grabaciones: «Agregar al portal» una grabación como grabación de una sesión en vivo." }, // @plantilla-quitar(servicios)
  { key: "certificates.issue", module: "services", label: "Emitir certificados", description: "Emitir y volver a emitir el certificado de un servicio (un diseño del Diseñador IA)." }, // @plantilla-quitar(servicios)
  { key: "certificates.void", module: "services", label: "Anular certificados", description: "Anular el certificado de un servicio, con motivo: su link pasa a decir «Anulado»." }, // @plantilla-quitar(servicios)
  { key: "community.view", module: "services", label: "Ver la comunidad", description: "La comunidad de cada programa y los comentarios de las clases." }, // @plantilla-quitar(servicios)
  { key: "community.reply", module: "services", label: "Responder en la comunidad", description: "Responder, comentar y publicar como el negocio o con la etiqueta «Equipo»; marcar como visto." }, // @plantilla-quitar(servicios)
  { key: "community.moderate", module: "services", label: "Moderar la comunidad", description: "Ocultar con motivo, fijar, silenciar a un estudiante y resolver reportes." }, // @plantilla-quitar(servicios)
  { key: "community.spaces", module: "services", label: "Espacios de la comunidad", description: "Ordenar, renombrar y archivar los espacios, quién publica en cada uno y los comentarios en las clases." }, // @plantilla-quitar(servicios)
  { key: "tutor.manage", module: "services", label: "Configurar el tutor del programa", description: "El asistente IA del programa: prenderlo, duplicarlo, sus límites y créditos, y el límite propio de un estudiante." }, // @plantilla-quitar(servicios)
  { key: "tutor.knowledge", module: "services", label: "Base de conocimiento del tutor", description: "Ver, agregar y quitar los materiales que usa el tutor del programa." }, // @plantilla-quitar(servicios)
  { key: "fame.manage", module: "services", label: "Sala de la fama", description: "Portal › programa › Proyectos y facturación: qué cuenta en la Sala de la fama, solo verificados, lo de antes del programa y los hitos." }, // @plantilla-quitar(proyectos)
  { key: "student_revenue.manage", module: "services", label: "Pagos que reportan los estudiantes", description: "Cargar un pago a nombre del estudiante, verificarlo o quitar la verificación, ajustar el total y pedir el comprobante." }, // @plantilla-quitar(proyectos)
  { key: "projects.templates", module: "services", label: "Mesa de trabajo de Mis proyectos", description: "Los pasos del método, las instrucciones de cada prompt y de cada análisis (con versiones), las tareas, los rangos de presupuesto y el banco de ideas." }, // @plantilla-quitar(proyectos)
  { key: "portal.view", module: "services", label: "Ver el Portal", description: "Ver Portal, sus programas y Por revisar, sin cambiar nada." }, // @plantilla-quitar(servicios)
  { key: "portal.sections", module: "services", label: "Prender el portal y sus secciones", description: "El acceso al portal de una variante, las secciones del programa y los términos al entrar." }, // @plantilla-quitar(servicios)
  { key: "portal.access_rules", module: "services", label: "Reglas de las secciones del portal", description: "Cuándo se abre cada sección en una variante, cómo se ve cerrada, hasta cuándo dura y sus límites." }, // @plantilla-quitar(servicios)
  { key: "portal.settings", module: "services", label: "Ajustes del portal", description: "La dirección del portal, el remitente, la bienvenida, cómo se entra y el soporte." }, // @plantilla-quitar(servicios)
  { key: "portal.accounts", module: "services", label: "Cuentas del portal", description: "Invitar al portal, reenviar la invitación y suspender o reactivar la cuenta de un estudiante." }, // @plantilla-quitar(servicios)
  { key: "portal.view_as", module: "services", label: "Ver como estudiante", description: "Abrir el portal de un estudiante en solo lectura por 30 minutos. Mismo alcance que ver los servicios." }, // @plantilla-quitar(servicios)

  // ── Integraciones ───────────────────────────────────────────────────────
  { key: "integrations.view", module: "integrations", label: "Ver las integraciones", description: "El estado de cada integración, sin las claves ni botones de cambio." },
  { key: "integrations.manage", module: "integrations", label: "Administrar integraciones", description: "Conectar cuentas del negocio y guardar claves: IA, email, Meta Ads, publicación." },
  { key: "channels.manage", module: "integrations", label: "Administrar canales", description: "Conectar y desconectar Instagram, WhatsApp y email." },

  // ── Equipo ──────────────────────────────────────────────────────────────
  { key: "team.view", module: "team", label: "Ver el equipo", description: "Quiénes son, con qué rol y desde cuándo. Sin cambiar nada." },
  { key: "team.invite", module: "team", label: "Invitar personas", description: "Invitar por email o por link, reenviar, renovar y anular invitaciones. Solo con roles que uno mismo puede dar." },
  { key: "team.manage", module: "team", label: "Administrar el equipo", description: "Cambiarle el rol a una persona." },
  { key: "team.remove", module: "team", label: "Quitar personas del equipo", description: "Solo el Owner. Saca a alguien del negocio.", ownerOnly: true },
  { key: "roles.view", module: "team", label: "Ver los roles", description: "La lista de roles y lo que puede cada uno, sin editar." },
  { key: "roles.manage", module: "team", label: "Administrar roles", description: "Crear roles y elegir qué puede cada uno. Solo puede dar permisos que uno mismo tiene." },

  // ── Configuración ───────────────────────────────────────────────────────
  { key: "settings.general", module: "settings", label: "Cambiar la configuración general", description: "Nombre del negocio, palabras clave, no contactar, zona horaria, retención de archivos y los ajustes del negocio." },
  { key: "audit.view", module: "settings", label: "Ver la actividad", description: "El historial de lo que cambió y quién lo cambió." },
  { key: "data.export", module: "settings", label: "Exportar datos", description: "Bajar a CSV las respuestas de formularios, los reportes de fin de día, las corridas de IA y la tabla de anuncios." }, // @plantilla-quitar(formularios)
  // @plantilla-sin(formularios): { key: "data.export", module: "settings", label: "Exportar datos", description: "Bajar a CSV las corridas de IA y la tabla de anuncios." },
  { key: "workspace.transfer", module: "settings", label: "Transferir la propiedad", description: "Solo el Owner. Es irreversible.", reserved: true, ownerOnly: true },
];

export const ALL_PERMISSION_KEYS: string[] = PERMISSION_KEYS.map((p) => p.key);

export function permissionsOfModule(module: PermissionModule): PermissionDefinition[] {
  return PERMISSION_KEYS.filter((p) => p.module === module);
}

export function permissionLabel(key: string): string {
  return PERMISSION_KEYS.find((p) => p.key === key)?.label ?? key;
}

/** Las claves que la pantalla de roles muestra (todas menos las reservadas). */
export const VISIBLE_PERMISSION_KEYS: PermissionDefinition[] = PERMISSION_KEYS.filter((p) => !p.reserved);

/** Las claves solo-Owner: ni el Admin ni un rol personalizado las tienen. */
export const OWNER_ONLY_KEYS: string[] = PERMISSION_KEYS.filter((p) => p.ownerOnly).map((p) => p.key);

/** Los permisos de un grupo tal como los muestra la pantalla: sin las reservadas. */
export function visiblePermissionsOfModule(module: PermissionModule): PermissionDefinition[] {
  return VISIBLE_PERMISSION_KEYS.filter((p) => p.module === module);
}

// ── Alcances ──────────────────────────────────────────────────────────────

/** Los modulos donde importa CUANTO se ve, no solo si se ve. */
export const SCOPED_MODULES = [
  "leads",
  "bookings",
  "calls", // @plantilla-quitar(llamadas)
  "sales", // @plantilla-quitar(ventas)
  "commissions", // @plantilla-quitar(comisiones)
  "tasks", // @plantilla-quitar(tareas)
  "services", // @plantilla-quitar(servicios)
] as const;
export type ScopedModule = (typeof SCOPED_MODULES)[number];

/**
 * `own` = solo donde esta asignado. `all` = todo el workspace.
 * `own_unassigned` = lo suyo + lo que no tiene a nadie asignado: solo existe
 * para los leads (00136); en agendas y ventas no significa nada. Las conversaciones
 * no tienen un alcance global: se eligen por cuenta (`channels`, 00249).
 * `areas` = lo suyo + lo de ciertas areas: solo existe para las grabaciones (`call_areas`, 00301).
 */
export type PermissionScope = "own" | "own_unassigned" | "areas" | "all";

export const SCOPE_LABELS: Record<PermissionScope, string> = {
  own: "Solo los suyos",
  own_unassigned: "Los suyos + los sin asignar",
  areas: "Los suyos + los de ciertas áreas",
  all: "Todos los del negocio",
};

/** Los alcances que se pueden elegir para cada modulo. */
export function scopeOptionsFor(module: ScopedModule): readonly PermissionScope[] {
  if (module === "calls") return ["own", "areas", "all"] as const; // @plantilla-quitar(llamadas)
  return module === "leads" ? (["own", "own_unassigned", "all"] as const) : (["own", "all"] as const);
}

/** Un valor guardado, validado para ese modulo: lo que no conoce es `own`, lo mas angosto. */
export function normalizeScope(module: ScopedModule, value: unknown): PermissionScope {
  return scopeOptionsFor(module).includes(value as PermissionScope) ? (value as PermissionScope) : "own";
}

// ── Los tres roles de sistema ─────────────────────────────────────────────

export interface RolePermissions {
  keys: string[];
  scopes: Record<ScopedModule, PermissionScope>;
  /** La bandeja, por cuenta conectada (00249). */
  channels: ChannelsConfig;
  /** Con el alcance de grabaciones "areas": cuales (00301). */
  call_areas?: string[];
}

/**
 * Lo que puede un Member HOY.
 *
 * Sale de la caracterizacion (`member-baseline.test.ts`), no de lo que
 * pareceria razonable:
 *
 *  - Ve la bandeja de todas las cuentas y responde, pero solo en las
 *    conversaciones donde esta asignado (`MEMBER_CHANNELS`, aplicado por la RLS).
 *  - Ve y edita contactos con el mismo alcance y reasigna los que ve. NO importa ni borra.
 *  - Ve y edita flows (y los publica) y ve secuencias; NO las edita.
 *  - Ve el dashboard de chat. NO ve el de contenido ni el de anuncios.
 *  - Ve el agente. NO lo edita ni ve los costos.
 *  - En contenido: crea y edita sus piezas y las manda a revision. NO
 *    aprueba, NO programa, NO usa la IA.
 *  - NO ve Social, ni Canales, ni Conocimiento, ni nada de Ajustes.
 *  - Agenda (Etapa 4, §5 del plano): tiene agenda propia y ve y gestiona
 *    las agendas donde es anfitrion (alcance `own`). NO configura agendas
 *    ajenas ni las categorias.
 */
const MEMBER_KEYS = [
  "dashboards.chat.view",
  "contacts.view",
  "contacts.edit",
  // Reasignar los leads que ve: hoy puede hacerlo (nunca hubo un chequeo de rol). Se conserva
  // (plano §9.3, decision del 13/10/2026).
  "contacts.assign",
  "flows.view",
  "flows.edit",
  // Publicar flujos: hoy puede (la API no chequea el rol). Se conserva (plano §9.3). Se quita
  // sacando esta linea.
  "flows.publish",
  "sequences.view",
  "agents.view",
  "content.view",
  "content.create",
  "scheduling.use",
  "bookings.view",
  "bookings.manage",
  // Llamadas (decision 152): un Member ve las llamadas que grabo y las de los // @plantilla-quitar(llamadas)
  // contactos que puede ver. NO edita ni configura. // @plantilla-quitar(llamadas)
  "calls.view", // @plantilla-quitar(llamadas)
  // Formularios (alcance v7.1 §4.5): ve las respuestas de los contactos que ve // @plantilla-quitar(formularios)
  // (lo aplica la RLS). NO crea ni publica formularios. // @plantilla-quitar(formularios)
  "forms.view", // @plantilla-quitar(formularios)
  // Ventas (Etapa 5): un Member carga y cobra las ventas donde es setter o // @plantilla-quitar(ventas)
  // vendedor (alcance `own`, aplicado por la RLS y por las acciones). NO // @plantilla-quitar(ventas)
  // administra productos ni reglas de asignación (products.manage / assignment.manage). // @plantilla-quitar(ventas)
  "sales.view", // @plantilla-quitar(ventas)
  "sales.manage", // @plantilla-quitar(ventas)
  "payments.manage", // @plantilla-quitar(ventas)
  // Tareas (Extra A): un Member crea, edita y completa las tareas que creo, tiene a // @plantilla-quitar(tareas)
  // cargo o sigue (alcance `own`, aplicado por la RLS). NO borra (`tasks.delete`). // @plantilla-quitar(tareas)
  "tasks.view", // @plantilla-quitar(tareas)
  "tasks.edit", // @plantilla-quitar(tareas)
  // Comisiones (Extra I, cambio aprobado M9): un Member ve SUS propias comisiones (alcance // @plantilla-quitar(comisiones)
  // `own`, las que tiene a su nombre). Es lo unico que suma: NO administra comisiones // @plantilla-quitar(comisiones)
  // (`commissions.manage`) ni ve los gastos (`expenses.*`). // @plantilla-quitar(comisiones)
  "commissions.view", // @plantilla-quitar(comisiones)
  // @plantilla-desde(disenador)
  // Diseñador IA (cambio aprobado M12): un Member ve y edita diseños y plantillas (y usa la IA con los
  // topes del negocio). NO publica, no genera desde plantillas, no anula ni administra estilos y fuentes.
  "designer.view",
  "designer.edit",
  // @plantilla-hasta(disenador)
  // Servicios (cambio aprobado M11): un Member ve los servicios donde es responsable o setter o // @plantilla-quitar(servicios)
  // vendedor del contacto, tilda los pasos a su cargo y abre "Ver como estudiante" a esos clientes // @plantilla-quitar(servicios)
  // (alcance `own` del modulo services). NO crea, confirma, pausa ni cancela servicios. // @plantilla-quitar(servicios)
  "services.view", // @plantilla-quitar(servicios)
  "services.items", // @plantilla-quitar(servicios)
  "portal.view_as", // @plantilla-quitar(servicios)
  // Afiliados (cambio aprobado M11): un Member usa Mis links (su código y los links de los productos) y ve sus
  // referidos. NO asigna afiliados, no da de alta externos ni ve el resumen. // @plantilla-quitar(ventas)
  "affiliates.use", // @plantilla-quitar(ventas)
] as const;

/**
 * Copia de la lista del Member para la base (`private.member_permission_keys()`, 00208).
 * `lib/auth/member-sql-parity.test.ts` falla si las dos listas se separan.
 */
export const MEMBER_PERMISSION_KEYS: readonly string[] = MEMBER_KEYS;

export const SYSTEM_ROLE_PERMISSIONS: Record<"owner" | "admin" | "member", RolePermissions> = {
  owner: {
    keys: [...ALL_PERMISSION_KEYS],
    scopes: { leads: "all", bookings: "all", calls: "all", sales: "all", commissions: "all", tasks: "all", services: "all" }, // @plantilla-quitar(llamadas,ventas,comisiones,tareas,servicios)
    // @plantilla-sin(llamadas,ventas,comisiones,tareas): scopes: { leads: "all", bookings: "all" },
    channels: ALL_CHANNELS,
  },
  admin: {
    // Todo salvo lo solo-Owner (transferir la propiedad, quitar personas).
    keys: ALL_PERMISSION_KEYS.filter((key) => !OWNER_ONLY_KEYS.includes(key)),
    scopes: { leads: "all", bookings: "all", calls: "all", sales: "all", commissions: "all", tasks: "all", services: "all" }, // @plantilla-quitar(llamadas,ventas,comisiones,tareas,servicios)
    // @plantilla-sin(llamadas,ventas,comisiones,tareas): scopes: { leads: "all", bookings: "all" },
    channels: ALL_CHANNELS,
  },
  member: {
    keys: [...MEMBER_KEYS],
    scopes: { leads: "own", bookings: "own", calls: "own", sales: "own", commissions: "own", tasks: "own", services: "own" }, // @plantilla-quitar(llamadas,ventas,comisiones,tareas,servicios)
    // @plantilla-sin(llamadas,ventas,comisiones,tareas): scopes: { leads: "own", bookings: "own" },
    channels: MEMBER_CHANNELS,
  },
};

// ── Las tres preguntas ────────────────────────────────────────────────────

/**
 * Si ese rol tiene ese permiso.
 *
 * Una clave que no existe devuelve false. Es a proposito: un permiso mal
 * escrito no puede abrir una puerta, y ademas hace que renombrar una clave
 * cierre el acceso en vez de abrirlo.
 */
export function can(permissions: RolePermissions | null | undefined, key: string): boolean {
  if (!permissions) return false;
  if (!ALL_PERMISSION_KEYS.includes(key)) return false;
  return permissions.keys.includes(key);
}

/** Si tiene al menos uno de esos permisos. */
export function canAny(
  permissions: RolePermissions | null | undefined,
  keys: string[],
): boolean {
  return keys.some((key) => can(permissions, key));
}

/** Si tiene todos. */
export function canAll(
  permissions: RolePermissions | null | undefined,
  keys: string[],
): boolean {
  return keys.length > 0 && keys.every((key) => can(permissions, key));
}

/** El alcance de ese modulo. Sin permisos, el mas restrictivo. */
export function scopeFor(
  permissions: RolePermissions | null | undefined,
  module: ScopedModule,
): PermissionScope {
  return permissions?.scopes[module] ?? "own";
}

// ── Guardar y leer un rol ─────────────────────────────────────────────────

/**
 * Los permisos guardados, validados.
 *
 * Las claves que no existen se descartan en vez de romper: una clave vieja
 * en un rol guardado no puede dejar a alguien sin poder entrar. `can` las
 * rechazaria igual; sacarlas al leer mantiene la fila limpia.
 */
export function parsePermissions(value: unknown): RolePermissions {
  const record = (value ?? {}) as { keys?: unknown; scopes?: unknown; channels?: unknown; call_areas?: unknown };
  const scopes = (record.scopes ?? {}) as Record<string, unknown>;

  const scope = (module: ScopedModule): PermissionScope => normalizeScope(module, scopes[module]);

  return {
    keys: Array.isArray(record.keys)
      ? record.keys.filter((key): key is string => typeof key === "string" && ALL_PERMISSION_KEYS.includes(key))
      : [],
    scopes: { leads: scope("leads"), bookings: scope("bookings"), calls: scope("calls"), sales: scope("sales"), commissions: scope("commissions"), tasks: scope("tasks"), services: scope("services") }, // @plantilla-quitar(llamadas,ventas,comisiones,tareas,servicios)
    // @plantilla-sin(llamadas,ventas,comisiones,tareas): scopes: { leads: scope("leads"), bookings: scope("bookings") },
    channels: parseChannels(record.channels),
    ...(scopes.calls === "areas" ? { call_areas: parseCallAreas(record.call_areas) } : {}), // @plantilla-quitar(llamadas)
  };
}

/** Un rol sin ningun permiso (ni una cuenta de la bandeja) no sirve para nada: la pantalla lo advierte. */
export function isEmptyRole(permissions: RolePermissions): boolean {
  return permissions.keys.length === 0 && !hasAnyChannel(permissions.channels);
}

/** Los permisos de un rol de sistema, por su nombre. */
export function systemRolePermissions(role: string): RolePermissions | null {
  if (role === "owner" || role === "admin" || role === "member") {
    return SYSTEM_ROLE_PERMISSIONS[role];
  }
  return null;
}
