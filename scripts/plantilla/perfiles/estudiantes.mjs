// Perfil de la plantilla de ESTUDIANTES: que modulos no viajan y que archivos son de cada uno.
//
// Un archivo (o carpeta) va en `paths` de un modulo solo si es SOLO de ese modulo: el
// export lo borra entero. Lo que comparten un modulo y el resto del sistema se queda, y
// lo del modulo adentro de ese archivo se saca con marcas (ver ../markers.mjs).
//
// `scripts/plantilla/modulos.test.ts` controla que, borrando todo esto y sacando lo
// marcado, ningun archivo que se queda importe algo que se va, y que cada ruta de esta
// lista exista (una lista vieja falla). `scripts/plantilla/simulate-export.mjs` es la
// prueba fuerte: arma la copia y corre el chequeo de tipos.
//
// Rutas relativas a la raiz del repo, con "/".

const D = "app/(dashboard)/dashboard";

export const MODULES = {
  llamadas: {
    label: "Llamadas (Fathom y el analizador de llamadas)",
    paths: [
      "guias/manual/grabaciones.md",
      `${D}/llamadas`,
      `${D}/dashboards/llamadas`,
      "lib/calls",
      "lib/fathom",
      "components/calls",
      "components/dashboards/calls",
      "components/agents/tasks/calls",
      "components/contacts/calls-section.tsx",
      "lib/contacts/related/calls.ts",
      "components/settings/integrations/fathom-app-card.tsx",
      "lib/actions/call-profiles.ts",
      "lib/actions/call-profiles.test.ts",
      "lib/actions/call-proposals.ts",
      "lib/actions/call-proposals.test.ts",
      // Servicios A4 (F135 a F145): reuniones con servicio, propuestas, el contador del menú y la grabación que falta.
      "lib/actions/call-action-proposals.ts",
      "lib/actions/calls-badge.ts",
      "lib/actions/calls-service.ts",
      "lib/jobs/handlers/call-missing-recording.ts",
      "lib/actions/call-task-settings.ts",
      "lib/actions/call-task-settings.test.ts",
      "lib/actions/calls-edit.ts",
      "lib/actions/calls-edit.test.ts",
      "lib/actions/calls-panel.ts",
      // Los analizadores por área (00536): el modelo del agente de Ventas o Servicio para el análisis de grabaciones.
      "lib/ai-tasks/area-analyzer-models.ts",
      "lib/ai-tasks/area-analyzer-models.test.ts",
      "lib/actions/calls-import.ts",
      "lib/actions/calls-import.test.ts",
      "lib/actions/calls-link.ts",
      "lib/actions/calls-link.test.ts",
      "lib/actions/calls-objection.ts",
      "lib/actions/calls-objection.test.ts",
      "lib/actions/calls-test.ts",
      "lib/actions/calls-test.test.ts",
      "lib/actions/calls-use.ts",
      "lib/actions/calls-use.test.ts",
      "lib/actions/fathom.ts",
      "lib/actions/fathom.test.ts",
      "lib/dashboards/calls.ts",
      "lib/dashboards/calls.test.ts",
      "lib/dashboards/calls-load.ts",
      "lib/dashboards/calls-load.test.ts",
      "lib/jobs/handlers/call-analyze.ts",
      "lib/jobs/handlers/call-classify.ts",
      "lib/jobs/handlers/call-index-knowledge.ts",
      "lib/jobs/handlers/call-index-knowledge.test.ts",
      "lib/jobs/handlers/call-jobs.test.ts",
      "lib/jobs/handlers/call-summary.ts",
      "lib/jobs/handlers/call-summary.test.ts",
      "lib/jobs/handlers/fathom-history-import.ts",
      "lib/jobs/handlers/fathom-history-import.test.ts",
      "lib/jobs/handlers/fathom-sync.ts",
      "lib/jobs/handlers/fathom-sync.test.ts",
      "lib/flow-engine/registry/call-conditions.ts",
      "lib/flow-engine/registry/call-conditions.test.ts",
      "lib/flow-engine/registry/call-triggers.ts",
      "lib/flow-engine/registry/call-triggers.test.ts",
      "scripts/verify-calls.mjs",
    ],
  },
  formularios: {
    label: "Formularios (encuestas, fin de dia y contratos)",
    paths: [
      "guias/manual/formularios.md",
      `${D}/formularios`,
      `${D}/eod`,
      `${D}/contacts/[contactId]/formularios`,
      "app/f",
      "app/api/public/forms",
      "app/api/v1/eod",
      "lib/forms",
      "lib/eod",
      "lib/actions/forms",
      "lib/actions/eod",
      "components/forms",
      "components/eod",
      "components/contacts/forms-section.tsx",
      // «No avisarme más de este formulario» desde Notificaciones.
      "components/notifications/mute-form-button.tsx",
      "lib/contacts/related/forms.ts",
      "lib/contacts/related/forms.test.ts",
      "components/contacts/form-pdf-button.tsx",
      "components/flow-builder/panels/FormTriggerPanel.tsx",
      "components/flow-builder/panels/EodTriggerPanel.tsx",
      // Tu sitio web (CORS por workspace): la pantalla y su guía son de los formularios.
      `${D}/settings/integrations/sitio-web`,
      "components/settings/integrations/website-screen.tsx",
      "components/settings/integrations/website-card.tsx",
      "lib/settings/website-guide.ts",
      "lib/settings/website-guide.test.ts",
      // El link de baja que se pide desde esa web, y lo que solo usa esa cadena (CORS, cuerpo acotado,
      // origenes). La baja de cada email sigue viajando: es otra cosa (`lib/email/unsubscribe*.ts`).
      ".claude/commands/conectar-web.md",
      "app/api/public/email/unsubscribe-link",
      "lib/actions/website-settings.ts",
      "lib/email/unsubscribe-link.ts",
      "lib/email/unsubscribe-link.test.ts",
      "lib/email/unsubscribe-link-ports.ts",
      "lib/http",
      "lib/settings/website.ts",
      "lib/settings/website.test.ts",
      "lib/jobs/handlers/contract-email.ts",
      "lib/jobs/handlers/contract-email.test.ts",
      "lib/jobs/handlers/contract-pdf.ts",
      "lib/jobs/handlers/contract-pdf.test.ts",
      "lib/jobs/handlers/eod-reminder.ts",
      "lib/jobs/handlers/form-partial-abandon.ts",
      "lib/flow-engine/registry/form-triggers.ts",
      "lib/flow-engine/registry/eod-triggers.ts",
      "scripts/verify-forms.mjs",
      "scripts/verify-forms.impl.ts",
      "scripts/verify-form-partials.mjs",
      "scripts/verify-form-partials.impl.ts",
      "scripts/verify-eod.mjs",
      "scripts/verify-eod.impl.ts",
    ],
  },
  ventas: {
    label: "Ventas (ventas, pagos, cobranza y mora)",
    paths: [
      "guias/manual/ventas.md",
      "guias/manual/afiliados.md",
      `${D}/ventas`,
      "lib/sales",
      "components/sales",
      "components/contacts/sales-section.tsx",
      "lib/contacts/related/sales.ts",
      "lib/contacts/related/sales.test.ts",
      "components/settings/sales-settings.tsx",
      "components/settings/payment-methods-card.tsx",
      "components/flow-builder/panels/SalesTriggerPanel.tsx",
      // Filtros de los disparadores: el catálogo de productos y variantes, y el de afiliados.
      "components/flow-builder/panels/AffiliateTriggerPanel.tsx",
      "components/flow-builder/panels/use-product-scope-catalog.ts",
      "lib/actions/product-scope-catalog.ts",
      "lib/actions/sales.ts",
      "lib/actions/sales.test.ts",
      "lib/actions/sales-attribution.ts",
      "lib/actions/sales-attribution.test.ts",
      "lib/actions/sales-automation.ts",
      "lib/actions/sales-contract.ts",
      "lib/actions/sales-contract.characterization.test.ts",
      "lib/actions/sales-create.test.ts",
      "lib/actions/sales-settings.ts",
      "lib/actions/sales-settings.test.ts",
      "lib/actions/payments.ts",
      "lib/actions/payments.test.ts",
      "lib/actions/contact-touches.ts",
      "lib/actions/contact-touches.test.ts",
      "lib/jobs/handlers/payment-relative.ts",
      "lib/jobs/handlers/payments-overdue-sweep.ts",
      "lib/jobs/handlers/payments-overdue-sweep.test.ts",
      "lib/flow-engine/registry/sales-conditions.ts",
      "lib/flow-engine/registry/sales-triggers.ts",
      "lib/flow-engine/registry/sales-triggers.test.ts",
      "lib/flow-engine/nodes/sales-actions.ts",
      "lib/flow-engine/nodes/sales-actions.test.ts",
      "scripts/verify-sales.mjs",
      "scripts/verify-payment-methods.mjs",
      // El dashboard General cruza Contactos, Agenda, Ventas y Pagos: sigue a Ventas.
      `${D}/dashboards/general`,
      "lib/dashboards/general",
      "components/dashboards/general",
      // Afiliados y links (Servicios A1, bloque AF): siguen a Ventas.
      `${D}/afiliados`,
      `${D}/mis-links`,
      "app/r",
      "lib/affiliates",
      "components/affiliates",
      "lib/actions/affiliates.ts",
      "lib/flow-engine/registry/affiliate-triggers.ts",
      "scripts/verify-affiliates.mjs",
    ],
  },
  tareas: {
    label: "Tareas",
    paths: [
      "guias/manual/tareas.md",
      `${D}/tareas`,
      "lib/tasks",
      "components/tasks",
      "lib/contacts/related/tasks.ts",
      "lib/contacts/related/tasks.test.ts",
      "components/flow-builder/panels/TaskTriggerPanel.tsx",
      "components/flow-builder/panels/CreateTaskPanel.tsx",
      "components/flow-builder/panels/CompleteTaskPanel.tsx",
      "components/settings/payment-tasks-card.tsx",
      "components/scheduling/bookings/calendar-tasks.tsx",
      // Comentarios del equipo (Servicios A4, F132): solo los usan Tareas y Llamadas, y en este perfil no viaja
      // ninguno de los dos. La poda saca la tabla `comments` y sus funciones.
      "lib/team-comments",
      "components/team-comments",
      "lib/actions/team-comments.ts",
      "components/scheduling/bookings/calendar-grid.tasks.test.ts",
      "lib/actions/tasks.ts",
      "lib/actions/tasks.test.ts",
      "lib/actions/task-settings.ts",
      "lib/agent/tools/create-task.ts",
      "lib/agent/tools/create-task.test.ts",
      "lib/agent/escalate-task.test.ts",
      "lib/jobs/handlers/tasks-due-sweep.ts",
      "lib/jobs/handlers/tasks-due-sweep.test.ts",
      "lib/flow-engine/registry/task-triggers.ts",
      "lib/flow-engine/registry/task-triggers.test.ts",
      "lib/flow-engine/nodes/create-task.ts",
      "lib/flow-engine/nodes/create-task.test.ts",
      "lib/flow-engine/nodes/complete-task.ts",
      "lib/flow-engine/nodes/complete-task.test.ts",
      "scripts/verify-tasks.mjs",
      "scripts/verify-tasks.impl.ts",
    ],
  },
  finanzas: {
    label: "Finanzas (gastos, proveedores, gastos que se repiten y resumen)",
    paths: [
      "guias/manual/finanzas.md",
      `${D}/finanzas`,
      "lib/finance",
      "components/finance",
      "app/api/v1/expenses",
      "components/settings/finance-auto-card.tsx",
      "components/settings/finance-categories-card.tsx",
      "components/settings/finance-settings.tsx",
      "lib/actions/finance-auto.ts",
      "lib/actions/finance-auto.test.ts",
      "lib/actions/finance-categories.ts",
      "lib/actions/finance-expenses.ts",
      "lib/actions/finance-expenses.commission-notice.test.ts",
      "lib/actions/finance-recurring.ts",
      "lib/actions/finance-recurring.test.ts",
      "lib/actions/finance-vendors.ts",
      "lib/jobs/handlers/finance-daily.ts",
      "lib/jobs/handlers/finance-daily.test.ts",
      "scripts/verify-expenses.mjs",
    ],
  },
  comisiones: {
    label: "Comisiones",
    paths: [
      "guias/manual/comisiones.md",
      "lib/commissions",
      "components/commissions",
      "app/api/v1/commissions",
      "lib/actions/commission-rules.ts",
      "lib/actions/commission-rules.test.ts",
      "lib/actions/commission-rules-lookup.ts",
      "lib/actions/commission-rules-lookup.test.ts",
      "lib/actions/commissions.ts",
      "lib/actions/commissions.test.ts",
      "lib/actions/commissions-ui.ts",
      "lib/actions/commission-edit.ts",
      "lib/jobs/handlers/commissions-payment.ts",
      "lib/jobs/handlers/commissions-payment.test.ts",
      "scripts/verify-commissions.mjs",
    ],
  },
  webhooks: {
    label: "Webhooks entrantes",
    paths: [
      `${D}/settings/integrations/webhooks`,
      "app/api/hooks",
      "lib/webhooks",
      "components/webhooks",
      "components/settings/integrations/webhooks-card.tsx",
      "components/flow-builder/panels/WebhookTriggerPanel.tsx",
      "components/flow-builder/panels/UpsertContactPanel.tsx",
      "components/flow-builder/nodes/upsert-contact-node.tsx",
      "lib/actions/webhook-endpoints.ts",
      "lib/actions/webhook-endpoints.test.ts",
      "lib/actions/webhook-flow-editor.ts",
      "lib/flow-engine/registry/webhook-triggers.ts",
      "lib/flow-engine/nodes/upsert-contact.ts",
      "scripts/verify-inbound-webhooks.mjs",
    ],
  },
  // Servicios, portal y afiliados (Servicios A1). Los esquemas `app_servicio` y `app_servicio_portal`, sus triggers y
  // sus columnas no viajan: la plantilla arranca con sus propias migraciones.
  servicios: {
    label: "Servicios y portal (camino del cliente, accesos, programa)",
    paths: [
      "guias/manual/clientes-y-portal.md",
      `${D}/settings/productos/[id]/variantes`,
      `${D}/clientes`,
      `${D}/portal`,
      "lib/services",
      "lib/portal-admin",
      "lib/program",
      "components/services",
      "lib/actions/services.ts",
      "lib/actions/services-contact.test.ts",
      "lib/actions/portal-admin.ts",
      "lib/actions/program.ts",
      "lib/actions/live-sessions.ts",
      // Confirmar o rechazar un pedido de asistencia desde Notificaciones.
      "lib/actions/attendance-requests.ts",
      "components/notifications/attendance-buttons.tsx",
      "lib/actions/service-certificates.ts",
      "lib/actions/community.ts",
      // La invitación para pasarse (00404).
      "lib/actions/variant-invitation.ts",
      "scripts/verify-invitacion-upgrade.mjs",
      "lib/actions/tutor.ts",
      // El Asistente IA del portal (F230): corre el tutor para /api/portal/tutor.
      "lib/portal-tutor",
      "lib/jobs/handlers/svc-certificate.ts",
      "lib/jobs/handlers/svc-daily.ts",
      // Servicios A3 (F128): avisos del estudiante y el resumen semanal.
      "lib/portal-notify",
      // Servicios A3 (F129): los puntos.
      "lib/portal-points",
      "lib/actions/points.ts",
      // Portal B2: lo que el portal le pide a SSA (firmado).
      "app/api/portal",
      "lib/jobs/handlers/portal-digest.ts",
      // El aviso por correo de un post de la comunidad (00405).
      "lib/jobs/handlers/community-post-email.ts",
      "lib/jobs/handlers/community-post-email.test.ts",
      "lib/flow-engine/nodes/service-actions.ts",
      "lib/flow-engine/nodes/service-action-detail.ts",
      "lib/flow-engine/nodes/service-action-detail.test.ts",
      "lib/flow-engine/nodes/service-portal-invite.test.ts",
      "lib/flow-engine/registry/service-triggers.ts",
      "components/flow-builder/panels/ServiceActionPanel.tsx",
      // Servicios A2 (F122): las listas de Servicios del editor de automatizaciones.
      "components/flow-builder/panels/ServiceTriggerPanel.tsx",
      "components/flow-builder/panels/service-key-select.tsx",
      "components/flow-builder/panels/use-service-picker.ts",
      "lib/actions/service-picker.ts",
      // Servicios A4: topes de cartera, evidencia del paso, el servicio dentro de la tarea y «el responsable del servicio».
      "lib/actions/service-capacity.ts",
      "lib/actions/service-evidence.ts",
      "lib/actions/task-service.ts",
      "lib/flow-engine/nodes/service-owner.ts",
      "lib/ui/topbar-placement.test.ts",
      "lib/notifications/service-types.test.ts",
      "scripts/verify-services.mjs",
      "scripts/verify-responsive.mjs",
      "scripts/verify-portal-schema.mjs",
      "scripts/verify-program/verify-ce.ts",
      "scripts/verify-program.mjs",
      "scripts/verify-points.mjs",
      "scripts/verify-servicios-migracion.mjs",
      "scripts/verify-servicios-migracion.spec.mjs",
      "scripts/servicios-api-schema.mjs",
      "scripts/verify-api-schemas.mjs",
    ],
  },
  // Extensión de proyectos (Corrida C): Mis proyectos, la mesa de trabajo, los pagos reportados, la Sala de la fama y
  // el revisor. Su esquema `app_servicio_proyectos` no viaja (la migración entera lleva @plantilla-quitar(proyectos)).
  proyectos: {
    label: "Extensión de proyectos (Mis proyectos, facturación, Sala de la fama, revisor)",
    paths: ["lib/projects", "lib/actions/projects.ts", "components/services/portal/program-projects.tsx", "components/services/records/service-projects.tsx"],
  },
  // Diseñador IA (disenos, plantillas, generaciones, link publico /d/ y el servicio de render). Sus tablas,
  // funciones y buckets salen en poda.sql; lo que toca en Contenido, Automatizaciones y el menu, con marcas.
  disenador: {
    label: "Diseñador IA (diseños, plantillas, generaciones y el servicio de render)",
    paths: [
      "guias/manual/disenador.md",
      `${D}/disenos`,
      "app/d",
      "lib/designer",
      "components/designer",
      "lib/actions/designer",
      "lib/ai-threads",
      // El asistente del equipo guarda sus conversaciones en ai_threads / ai_messages, que en esta plantilla salen
      // con el Diseñador (poda.sql): viaja y se va junto con él.
      "lib/assistant",
      "lib/actions/assistant.ts",
      "components/assistant",
      "app/api/assistant",
      `${D}/asistente`,
      "lib/jobs/handlers/designer.ts",
      "lib/flow-engine/nodes/design-generate.ts",
      "lib/flow-engine/nodes/design-generate.test.ts",
      "lib/flow-engine/nodes/send-email-design.test.ts",
      "components/flow-builder/panels/DesignGeneratePanel.tsx",
      "components/content/drawer/piece-designer.tsx",
      "components/content/drawer/piece-drawer.designer.test.ts",
      "components/content/kanban.designer.test.ts",
      "lib/content/piece-designs.ts",
      "lib/content/piece-designs.test.ts",
      "lib/content/load-piece-designer.test.ts",
      "lib/content/load-designed.ts",
      "lib/content/load-designed.test.ts",
      "scripts/verify-designer.mjs",
      "scripts/verify-designer",
      "render",
      "types/sanitize-html.d.ts",
    ],
  },
  // No es un modulo de la app: lo que solo tiene sentido en el proyecto y no viaja a
  // ninguna plantilla. Columnas que el sistema ya no lee (la plantilla no las crea),
  // tests que fijan una migracion vieja del proyecto y comentarios que cuentan su
  // historia. Se marca con @plantilla-quitar(proyecto) y compania; no tiene rutas.
  proyecto: {
    label: "Solo del proyecto (historia, objetos sin uso)",
    // Una reparacion de datos de una sola vez: en una base nueva no hay nada que reparar.
    paths: ["scripts/backfill-missing-first-touch.mjs"],
  },
  sitio: {
    label: "Sitio publico del clon",
    paths: ["app/(sitio)", "public/sitio", "lib/site", "app/sitemap.ts"],
    // Lo que se pone en lugar de lo borrado (la version por defecto, como hace
    // scripts/export-template.mjs con cualquier clon).
    replacements: { "app/(sitio)": "scripts/template-files/sitio" },
  },
};

/** Los modulos que esta plantilla NO lleva (todos los del perfil). */
export const EXCLUDED = Object.keys(MODULES);

/**
 * Tests que no son de un modulo pero lo usan tanto (importan su codigo, o fijan sus claves,
 * alcances o datos) que sin el no compilan. Se borran si se excluye CUALQUIERA de sus
 * modulos. Es una lista provisoria (F2): la F3 decide cuales se adaptan a la plantilla.
 * Formato: { path, modules: [...], why }.
 */
const SCOPES = ["llamadas", "ventas", "comisiones", "tareas", "servicios"];
export const excludeTests = [
  { path: "scripts/export-template.test.ts", modules: ["proyecto"], why: "prueba el export desde el repo del proyecto (necesita git y los archivos de plantilla); en la copia no tiene que correr" },
  { path: "lib/manual/manual-freshness.test.ts", modules: ["proyecto"], why: "compara la huella de cada capítulo del manual con el código completo; el export saca partes de esos archivos" },
  { path: "lib/cron/guards.test.ts", modules: ["proyecto"], why: "lee las migraciones del proyecto una por una; en la plantilla van consolidadas" },
  { path: "lib/dashboards/chat/core-migration.test.ts", modules: ["proyecto"], why: "lee la migracion 00305 por su nombre; en la plantilla van consolidadas" },
  { path: "lib/email/portal-invite-email.test.ts", modules: ["servicios"], why: "prueba la invitación al portal, que es de Servicios" },
  { path: "components/automations/step-tree-render.test.ts", modules: ["formularios"], why: "arma el editor de pasos con el «Solo si…» de Formularios" },
  { path: "lib/automations/condition-builder-model.test.ts", modules: ["formularios"], why: "usa las preguntas de un formulario" },
  { path: "lib/automations/editor-characterization.test.ts", modules: ["formularios"], why: "caracteriza las plantillas de Formularios" },
  { path: "lib/automations/explain-parity.test.ts", modules: ["formularios"], why: "prueba con respuestas de formularios" },
  { path: "lib/automations/flow-summary.test.ts", modules: ["formularios"], why: "usa las plantillas de Formularios" },
  { path: "lib/automations/step-catalog.test.ts", modules: ["formularios"], why: "usa las plantillas de Formularios" },
  { path: "lib/automations/step-tree-edit.test.ts", modules: ["formularios"], why: "usa el esquema de variables de Formularios" },
  { path: "lib/automations/step-tree-save.test.ts", modules: ["formularios"], why: "usa las plantillas de Formularios" },
  { path: "lib/automations/step-tree.test.ts", modules: ["formularios"], why: "usa las plantillas de Formularios" },
  { path: "lib/automations/test-values.test.ts", modules: ["formularios"], why: "prueba los valores de una respuesta de formulario" },
  { path: "lib/flow-engine/condition-catalog.test.ts", modules: ["formularios", "ventas"], why: "cruza los esquemas de Formularios y Ventas" },
  { path: "lib/antispam/rate-limit.test.ts", modules: ["formularios"], why: "usa los topes de Formularios" },
  { path: "lib/auth/export-endpoints.test.ts", modules: ["formularios"], why: "recorre los exports de respuestas y de fin de dia" },
  { path: "lib/flow-engine/automation-events-routing.test.ts", modules: ["tareas"], why: "enruta eventos de Tareas" },
  { path: "lib/flow-engine/automation-events-system.test.ts", modules: ["tareas"], why: "usa eventos de Tareas" },
  { path: "lib/flow-engine/origin.test.ts", modules: ["webhooks"], why: "fija el origen de las sesiones de webhook" },
  { path: "lib/contacts/characterization-c2.test.ts", modules: ["ventas"], why: "caracteriza el alta de contactos desde Ventas" },
  { path: "lib/actions/team.test.ts", modules: ["llamadas"], why: "prueba la revocacion de Fathom al salir del equipo" },
  { path: "lib/ai-tasks/catalog.test.ts", modules: ["llamadas"], why: "fija las tres tareas de IA de Llamadas" },
  { path: "lib/ai-tasks/technical-preview.test.ts", modules: ["llamadas"], why: "fija la parte tecnica de las tareas de Llamadas" },
  { path: "lib/audit-history.test.ts", modules: ["tareas", "llamadas", "ventas", "formularios", "finanzas", "comisiones"], why: "fija las etiquetas del historial de los modulos" },
  { path: "lib/audit-query.test.ts", modules: ["comisiones", "ventas", "llamadas", "formularios", "tareas"], why: "fija los links y etiquetas de los modulos" },
  { path: "lib/actions/roles.patch.test.ts", modules: SCOPES, why: "fija los alcances de los modulos" },
  { path: "lib/actions/team.invite.test.ts", modules: SCOPES, why: "fija los alcances de los modulos" },
  { path: "lib/auth/permissions.test.ts", modules: SCOPES, why: "fija las claves y los alcances de los modulos" },
  { path: "lib/auth/roles-admin.test.ts", modules: SCOPES, why: "fija los alcances de los modulos" },
  { path: "lib/settings/permissions-characterization.test.ts", modules: SCOPES, why: "caracteriza los permisos con los alcances de los modulos" },
  { path: "lib/team/grant.test.ts", modules: SCOPES, why: "fija los alcances de los modulos" },
  { path: "lib/team/grant.cases.test.ts", modules: SCOPES, why: "corre lib/team/grant.cases.json, que fija claves y alcances de los modulos (lo comparte con la base)" },
  { path: "lib/auth/access-matrix.characterization.test.ts", modules: ["llamadas", "formularios", "ventas", "tareas", "finanzas", "comisiones", "webhooks"], why: "compara contra la foto access-matrix.baseline.json, que tiene las pantallas y acciones de los modulos" },
  { path: "lib/flow-engine/member-flow.test.ts", modules: ["formularios"], why: "prueba los flujos de una persona del equipo con el disparador del fin de dia" },
  { path: "lib/flow-engine/nodes/branch.test.ts", modules: ["formularios"], why: "arma cada caso con las respuestas de un formulario" },
  { path: "lib/actions/flow-conditions.test.ts", modules: ["formularios"], why: "lee las preguntas del formulario del disparador" },
  { path: "lib/dashboards/ads-columns.test.ts", modules: ["ventas"], why: "fija el catalogo de columnas de anuncios con las de ventas (Ventas, Revenue, Cash, ROAS...)" },
  // Historia del proyecto: fijan una migracion vieja por su nombre (lo que cambio una reescritura de
  // una funcion, o lo que hizo un paso de datos). La plantilla arranca con las migraciones consolidadas
  // y no tiene esos archivos; lo que esas funciones garantizan hoy lo prueban los tests de paridad.
  { path: "lib/contacts/c2-migrations-diff.test.ts", modules: ["proyecto"], why: "fija el diff de tres reescrituras de funciones de una migracion vieja" },
  { path: "lib/contacts/record-touch-00215-diff.test.ts", modules: ["proyecto"], why: "fija el diff de una reescritura de record_contact_touch" },
  { path: "lib/contacts/find-or-create-migration.test.ts", modules: ["proyecto"], why: "lee el archivo de la migracion que creo la regla unica de contactos" },
  { path: "lib/scheduling/booking/create-booking-ad-ids.test.ts", modules: ["proyecto"], why: "fija el diff de una reescritura de create_booking" },
  { path: "lib/dashboards/ads-guide.test.ts", modules: ["proyecto"], why: "compara con docs/atribucion.md, y docs/ no viaja a la plantilla" },
  { path: "lib/contacts/c2-migrations-diff.snapshot.json", modules: ["proyecto"], why: "la foto que usa c2-migrations-diff.test.ts (que tampoco viaja)" },
  { path: "scripts/fixtures/audit-log-policies.before-00168.json", modules: ["proyecto"], why: "las politicas de audit_log antes de una migracion vieja; verify-audit-visibility solo la lee en el proyecto" },
];

/** Paquetes de npm que solo usa un modulo (el export los saca del package.json). */
export const PACKAGES = {
  "@tanstack/react-table": ["tareas"],
  "pdf-lib": ["formularios"],
  fflate: ["disenador"],
  "sanitize-html": ["disenador"],
};

/** De donde salen supabase/migrations, supabase/seeds y supabase/config.toml de la plantilla. */
export const SUPABASE_DIR = "plantilla-estudiantes/supabase";

/**
 * Archivos propios de la plantilla (CLAUDE.md, README.md, .env.example, .claude/...): el export
 * los copia encima de los del proyecto, con la misma ruta relativa. La carpeta no viaja.
 */
export const TEMPLATE_FILES = "scripts/template-files/estudiantes";

/**
 * Carpetas de herramientas de quien mantiene la plantilla: no son parte de lo que se
 * exporta y no se revisan como codigo de la app.
 */
export const TOOLING = [
  "scripts/plantilla",
  "plantilla-estudiantes",
  "scripts/verify-student-schema.mjs",
  "scripts/verify-template-schema.mjs",
  // La foto de la base de la plantilla de CLIENTES y el script que pone al dia el historial de
  // un cliente que instalo antes de ella: la de estudiantes se reinstala de cero.
  "plantilla-clientes",
  "scripts/migraciones-compactadas.mjs",
  "scripts/migraciones-compactadas.test.ts",
];

const norm = (p) => p.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/$/, "");
const under = (p, base) => p === base || p.startsWith(base + "/");

/** El modulo excluido al que pertenece una ruta, o null si se queda. */
export function moduleOfPath(path, excluded = EXCLUDED) {
  const p = norm(path);
  for (const id of excluded) {
    if (MODULES[id]?.paths.some((base) => under(p, base))) return id;
  }
  for (const t of excludeTests) {
    if (norm(t.path) === p && t.modules.some((m) => excluded.includes(m))) return t.modules[0];
  }
  return null;
}

/** true si la ruta no viaja a esta plantilla (es de un modulo excluido). */
export function isExcludedPath(path, excluded = EXCLUDED) {
  return moduleOfPath(path, excluded) !== null;
}

/** true si la ruta es una herramienta de la plantilla (no se exporta ni se revisa). */
export function isToolingPath(path) {
  const p = norm(path);
  return TOOLING.some((base) => under(p, base));
}
