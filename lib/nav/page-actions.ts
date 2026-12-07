/**
 * Que dice y que ofrece la barra superior de cada pantalla (F7).
 *
 * Hasta la etapa 2 cada pagina escribia su propio encabezado: un h1, a veces un
 * subtitulo, y los filtros y botones metidos adentro del contenido. Eso daba
 * dos barras en el celular (la del workspace y la de la pagina) y ningun lugar
 * donde ver, todo junto, que ofrece cada pantalla y a quien.
 *
 * Aca vive esa decision, como datos puros:
 *   - `PAGE_META`: el titulo y la explicacion (el ⓘ) de cada ruta.
 *   - `pageActions`: que botones y filtros van a la derecha, ya filtrados por
 *     el rol de quien mira.
 *
 * Las pantallas solo lo componen. Asi "un Member no ve Programar" es una linea
 * que se puede probar, y no algo escondido en el medio de un JSX.
 */

/** Como se muestra una accion en la barra. */
export type ActionKind = "primary" | "secondary" | "toggle" | "link";

export interface PageAction {
  /** Identificador estable, para que la pantalla sepa que renderizar. */
  id: string;
  label: string;
  kind: ActionKind;
  /** Solo para `link`. */
  href?: string;
  /** Lo ve quien tiene este permiso (Owner y Admin los tienen todos). */
  permission?: string;
  /** Lo ve quien tiene ALGUNO de estos permisos. */
  permissions?: string[];
}

export interface PageMeta {
  title: string;
  /** Lo que antes era subtitulo: ahora va en el ⓘ. */
  tooltip: string;
}

/**
 * Titulo y explicacion por ruta.
 *
 * Las rutas con parametro se guardan con el patron (`/dashboard/contacts/[id]`)
 * y se resuelven con `pageMetaFor`, que normaliza el pathname real.
 */
export const PAGE_META: Record<string, PageMeta> = {
  "/dashboard/dashboards/chat": {
    title: "Dashboards",
    tooltip: "Como viene la operacion de chat: cuanto se responde, que tan rapido y quien.",
  },
  "/dashboard/dashboards/ads": {
    title: "Dashboards",
    tooltip: "Como rinden tus anuncios de Meta: gasto, clics, leads y que campaña los trae.",
  },
  "/dashboard/anuncios": {
    title: "Anuncios",
    tooltip: "Tus campañas, conjuntos y anuncios de Meta, con lo que dice Meta al lado de lo que pasó en el CRM. Cuenta lo que pasó en el período elegido, no cuándo se publicó cada campaña.",
  },
  // @plantilla-desde(ventas)
  "/dashboard/dashboards/general": {
    title: "Dashboards",
    tooltip: "El embudo del negocio de punta a punta: contactos, agendas, confirmadas, asistidas y cierres, con la facturación, lo que falta cobrar y los seguimientos.",
  },
  // @plantilla-hasta(ventas)
  "/dashboard/dashboards/agenda": {
    title: "Dashboards",
    tooltip: "Las reuniones del periodo: cuántas se agendaron, quién las pide, de dónde vienen y cómo terminaron.",
  },
  "/dashboard/dashboards/unified": {
    title: "Dashboards",
    tooltip: "Lo organico y lo pago del mismo periodo, uno al lado del otro.",
  },
  "/dashboard/dashboards/ads/sin-vincular": {
    title: "Sin vincular",
    tooltip: "Los contactos que llegaron con datos de un anuncio y no se pudieron asociar a su campaña, conjunto o anuncio. Acá lo vinculás a mano o lo ignorás.",
  },
  "/dashboard/dashboards/ads/campaigns/[id]": {
    title: "Campaña",
    tooltip: "Como rinde esta campaña, con sus conjuntos y sus anuncios.",
  },
  "/dashboard/dashboards/ads/adsets/[id]": {
    title: "Conjunto de anuncios",
    tooltip: "Como rinde este conjunto y cada uno de sus anuncios.",
  },
  "/dashboard/dashboards/ads/ads/[id]": {
    title: "Anuncio",
    tooltip: "Como rinde este anuncio, con su creativo y sus rankings.",
  },
  "/dashboard/dashboards/content": {
    title: "Dashboards",
    tooltip:
      "Como rinde lo que publicas: seguidores, alcance, engagement y que formato funciona en cada red.",
  },
  "/dashboard/flows": {
    title: "Automatizaciones",
    tooltip: "Lo que el sistema hace solo cuando pasa algo: un mensaje, una reunión, un formulario, un pago…", // @plantilla-quitar(ventas,formularios)
    // @plantilla-sin(ventas,formularios): tooltip: "Lo que el sistema hace solo cuando pasa algo: un mensaje, un comentario, una reunión, una etiqueta…",
  },
  "/dashboard/flows/[flowId]/ejecuciones": {
    title: "Ejecuciones",
    tooltip: "Quién pasó por esta automatización, cuándo, cómo terminó y qué pasó en cada paso.",
  },
  "/dashboard/flows/templates": {
    title: "Plantillas de automatizaciones",
    tooltip: "Automatizaciones armadas para copiar y ajustar.",
  },
  "/dashboard/flows/cola": {
    title: "Cola de mensajes",
    tooltip:
      "Los WhatsApp de las automatizaciones que esperan su turno en cada número: salen de a uno, con esperas al azar, dentro del horario de envío del número y sin pasar su cupo. Lo que escribe el equipo cuenta en el cupo pero nunca espera.",
  },
  "/dashboard/inbox": {
    title: "Bandeja",
    tooltip: "Todas las conversaciones de todos los canales, en un solo lugar.",
  },
  "/dashboard/broadcasts": {
    title: "Broadcasts",
    tooltip: "Un mensaje a muchos contactos: por WhatsApp sale de a poco (para no arriesgar el número) y por email, enseguida.",
  },
  "/dashboard/broadcasts/[broadcastId]": {
    title: "Broadcast",
    tooltip: "A quiénes, por qué canal, el mensaje y el ritmo. Una vez en cola, el avance de cada envío.",
  },
  "/dashboard/sequences": {
    title: "Secuencias",
    tooltip: "Seguimientos automaticos que se pausan solos cuando el contacto contesta.",
  },
  "/dashboard/sequences/[sequenceId]": {
    title: "Secuencia",
    tooltip: "Los pasos del seguimiento y quienes estan inscriptos.",
  },
  "/dashboard/comentarios": {
    title: "Comentarios",
    tooltip: "Las automatizaciones de comentarios y cómo les fue. Se arman en el lienzo de cada automatización.",
  },
  "/dashboard/content": {
    title: "Contenido",
    tooltip:
      "De la idea a la publicacion: el guion, el caption, la media y en que redes sale cada pieza.",
  },
  "/dashboard/content/ideas": {
    title: "Ideas",
    tooltip: "Cada idea del banco con su estado, la pieza que salió de ella y de dónde salió: una grabación, un agente o una persona.",
  },
  "/dashboard/social": {
    title: "Social",
    tooltip: "Tu perfil de cada red y sus publicaciones, con las metricas que la red no muestra.",
  },
  "/dashboard/settings/roles": {
    title: "Roles",
    tooltip: "Que puede hacer cada persona del equipo, y que leads ve.",
  },
  "/dashboard/contacts": {
    title: "Contactos",
    tooltip: "El CRM: cada persona con su historial, sus etiquetas y quien la atiende.",
  },
  "/dashboard/contacts/[contactId]": {
    title: "Contacto",
    tooltip: "Todo lo que sabemos de esta persona y todo lo que paso con ella.",
  },
  // @plantilla-desde(formularios)
  "/dashboard/contacts/[contactId]/formularios": {
    title: "Formularios del contacto",
    tooltip: "Todos los formularios que respondió esta persona. Solo ves las respuestas de los contactos que podés ver.",
  },
  // @plantilla-hasta(formularios)
  "/dashboard/contacts/[contactId]/toques": {
    title: "Toques del contacto",
    tooltip: "Todas las veces que esta persona interactuó, del más nuevo al más viejo, con el canal y de dónde vino cada una.",
  },
  "/dashboard/contacts/import": {
    title: "Importar contactos",
    tooltip: "Subir un CSV. Los repetidos se unen por telefono o email, nunca por nombre.",
  },
  "/dashboard/drafts": {
    title: "Borradores",
    tooltip: "Respuestas que escribio el agente y esperan que alguien las apruebe.",
  },
  "/dashboard/channels": {
    title: "Canales",
    tooltip: "Las cuentas conectadas por las que entran y salen los mensajes.",
  },
  "/dashboard/agents": {
    title: "Agentes IA",
    tooltip: "Los agentes y las tareas de IA del negocio: que saben, que pueden hacer y que hicieron.",
  },
  "/dashboard/agents/[agentId]": {
    title: "Agente",
    tooltip: "Configuracion, herramientas, historial y costos de este agente.",
  },
  "/dashboard/agents/tareas/[task]": {
    title: "Tarea de IA",
    tooltip: "Cuando corre, sus instrucciones (si las tiene) y sus corridas.",
  },
  "/dashboard/agents/aprobaciones": {
    title: "Aprobaciones",
    tooltip: "Lo que proponen los agentes, una por una: aprobala, editala o rechazala con un motivo. Nada se aplica solo.",
  },
  "/dashboard/asistente": {
    title: "Asistente del equipo",
    tooltip: "Preguntale lo que necesites: consulta con lo que tu rol puede ver y lo que quiera crear te lo deja propuesto para que lo apruebes.",
  },
  "/dashboard/agents/calidad": {
    title: "Calidad de la IA",
    tooltip: "Por semana: cuánto se aprueba tal cual, cuánto se edita y por qué se rechaza.",
  },
  "/dashboard/agents/runs": {
    title: "Corridas",
    tooltip: "Todas las corridas de IA del workspace, de cualquier agente, tarea u origen.",
  },
  "/dashboard/agents/runs/[runId]": {
    title: "Turno del agente",
    tooltip: "Paso por paso de lo que hizo el agente en este turno.",
  },
  "/dashboard/knowledge": {
    title: "Conocimiento",
    tooltip: "Los documentos que el agente puede consultar para responder.",
  },
  "/dashboard/knowledge/[documentId]": {
    title: "Documento",
    tooltip: "Como quedo partido este documento para que el agente lo busque.",
  },
  "/dashboard/settings": {
    title: "Ajustes",
    tooltip: "Configuracion del negocio: equipo, integraciones, campos y recursos.",
  },
  "/dashboard/settings/team": {
    title: "Equipo",
    tooltip: "Quienes tienen acceso y con que permisos.",
  },
  // ── Llamadas (Fathom + analizador) ──────────────────────────────────── // @plantilla-quitar(llamadas)
  // @plantilla-desde(llamadas)
  "/dashboard/llamadas": {
    title: "Grabaciones de llamadas",
    tooltip: "Las grabaciones de llamadas de venta que entran desde Fathom, con su tipo, su análisis y su puntaje. Se consulta Fathom cada 10 minutos.",
  },
  // @plantilla-hasta(llamadas)
  // @plantilla-desde(llamadas)
  "/dashboard/llamadas/[id]": {
    title: "Llamada",
    tooltip: "La transcripción de la llamada y su análisis. El análisis se puede corregir; lo que dijo la IA queda guardado aparte.",
  },
  // @plantilla-hasta(llamadas)
  // @plantilla-desde(llamadas)
  "/dashboard/llamadas/mi-fathom": {
    title: "Mi Fathom",
    tooltip: "Conectá tu cuenta de Fathom para que tus llamadas de venta entren solas al sistema.",
  },
  // @plantilla-hasta(llamadas)
  // @plantilla-desde(llamadas)
  "/dashboard/dashboards/llamadas": {
    title: "Dashboards",
    tooltip: "La calidad de las llamadas de venta: puntaje por criterio, foco de cada closer y objeciones más frecuentes.",
  },
  // @plantilla-hasta(llamadas)
  // ── Formularios ─────────────────────────────────────────────────────── // @plantilla-quitar(formularios)
  // @plantilla-desde(formularios)
  "/dashboard/formularios": {
    title: "Formularios",
    tooltip: "Formularios para captar leads, medir satisfacción o firmar contratos. Cada respuesta crea o vincula un contacto con su atribución.",
  },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(disenador)
  "/dashboard/disenos": {
    title: "Diseñador IA",
    tooltip: "Diseñá carruseles, historias, presentaciones, certificados y páginas web con IA o a mano. Las plantillas generan piezas solas desde automatizaciones.",
  },
  "/dashboard/disenos/ajustes": {
    title: "Ajustes del Diseñador IA",
    tooltip: "Estilos propios para la IA y las fuentes del negocio (de Google o subidas).",
  },
  // @plantilla-hasta(disenador)
  // @plantilla-desde(formularios)
  "/dashboard/formularios/[id]": {
    title: "Formulario",
    tooltip: "Los campos, cómo se mapea a un contacto, las automatizaciones y cómo publicarlo.",
  },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(formularios)
  "/dashboard/formularios/[id]/respuestas": {
    title: "Respuestas",
    tooltip: "Lo que respondió la gente. Solo ves las respuestas de los contactos que podés ver.",
  },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(formularios)
  "/dashboard/formularios/[id]/respuestas/[submissionId]": {
    title: "Respuesta",
    tooltip: "Una respuesta con su contacto, su atribución y su versión del formulario.",
  },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(formularios)
  "/dashboard/formularios/[id]/metricas": {
    title: "Métricas",
    tooltip: "Vistas, inicios y envíos por día. La conversión es envíos sobre vistas.",
  },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(formularios)
  "/dashboard/formularios/[id]/encuesta": {
    title: "Encuesta",
    tooltip: "El puntaje de la encuesta: promedio o NPS, distribución y evolución.",
  },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(formularios)
  "/dashboard/formularios/[id]/reportes": {
    title: "Reportes",
    tooltip: "Los reportes de fin de día: una fila por persona y día, con los totales de cada métrica y quién falta hoy.",
  },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(formularios)
  "/dashboard/formularios/[id]/reportes/[reportId]": {
    title: "Reporte",
    tooltip: "Un reporte de fin de día: las preguntas generales, cada canal, la versión y si se corrigió.",
  },
  // @plantilla-hasta(formularios)
  // ── Reporte de fin de día (lo completa cada persona) ──────────────────  @plantilla-quitar(formularios)
  // @plantilla-desde(formularios)
  "/dashboard/eod": {
    title: "Mi reporte del día",
    tooltip: "Los reportes de fin de día que te tocan. Dejalo abierto y usalo como contador: todo se guarda solo.",
  },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(formularios)
  "/dashboard/eod/[formId]": {
    title: "Mi reporte del día",
    tooltip: "Todo lo que cargás se guarda solo, en el servidor y en este navegador. Al final del día, enviá el reporte.",
  },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(formularios)
  "/dashboard/formularios/[id]/automatizaciones/[flowId]": {
    title: "Automatización",
    tooltip: "Qué pasa cuando alguien responde este formulario: cuándo, bajo qué condición y qué se hace.",
  },
  // @plantilla-hasta(formularios)
  // ── Mi cuenta (00273) ─────────────────────────────────────────────────
  "/dashboard/cuenta": {
    title: "Mi cuenta",
    tooltip: "Tu nombre, tu foto, tus datos de contacto, tu contraseña y qué avisos te llegan y por dónde. Es tuyo: no cambia nada para el resto del equipo.",
  },
  "/dashboard/notificaciones": {
    title: "Notificaciones",
    tooltip: "Todos tus avisos: lo tuyo y lo general del negocio, sin lo que silenciaste en Mi cuenta → Notificaciones.",
  },
  // ── Agenda (Etapa 4) ──────────────────────────────────────────────────
  "/dashboard/agenda": {
    title: "Agenda",
    tooltip: "Las llamadas agendadas por tus leads y clientes: en lista, kanban o calendario. La configuracion esta en el engranaje.",
  },
  "/dashboard/agenda/configuracion/eventos": {
    title: "Eventos",
    tooltip: "Los tipos de llamada que se pueden agendar, con su link y su embed.",
  },
  "/dashboard/agenda/configuracion/eventos/[id]": {
    title: "Evento",
    tooltip: "Todo lo que define este evento: detalles, disponibilidad, formulario, limites, mensajes y flujos.",
  },
  "/dashboard/agenda/configuracion/eventos/[id]/flujos/[flowId]": {
    title: "Flujo del evento",
    tooltip: "Un flujo lineal: cuando se dispara, condiciones y los mensajes que envia. Se guarda como un flow mas y se puede abrir en el canvas.",
  },
  "/dashboard/agenda/configuracion/sin-evento": {
    title: "Reuniones sin evento",
    tooltip: "Los mensajes de las reuniones que se agendan a mano con un título libre: la confirmación, los recordatorios y los avisos.",
  },
  "/dashboard/agenda/configuracion/sin-evento/flujos/[flowId]": {
    title: "Flujo de reuniones sin evento",
    tooltip: "Cuándo se dispara y qué mensaje envía. Vale para todas las reuniones con título libre.",
  },
  "/dashboard/agenda/configuracion/disponibilidad": {
    title: "Disponibilidad",
    tooltip: "Tus horarios, sus excepciones por fecha y tu tiempo fuera.",
  },
  "/dashboard/agenda/configuracion/calendarios": {
    title: "Calendarios de Google",
    tooltip: "Tus cuentas de Google conectadas: en cuales se revisan conflictos y en cual se crean las agendas.",
  },
  "/dashboard/agenda/configuracion/categorias": {
    title: "Categorias",
    tooltip: "Areas y tipos con los que se clasifican los eventos y las agendas.",
  },
  "/dashboard/agenda/configuracion/ajustes": {
    title: "Ajustes",
    tooltip: "Tu usuario (va en los links), nombre, foto, zona horaria y formato de hora.",
  },
  "/dashboard/settings/integrations": {
    title: "Integraciones",
    tooltip:
      "Todo lo que este sistema conecta con afuera: canales, redes, email e IA. Las claves se guardan encriptadas y nunca se muestran.",
  },
  "/dashboard/settings/integrations/[providerId]": {
    title: "Integracion",
    tooltip: "Credenciales, cuentas conectadas y actividad de esta integracion.",
  },
  // @plantilla-desde(formularios)
  "/dashboard/settings/integrations/sitio-web": {
    title: "Tu sitio web",
    tooltip: "Las direcciones desde las que tu web puede mandar formularios a este sistema, y la guía para conectarla.",
  },
  // @plantilla-hasta(formularios)
  // @plantilla-desde(webhooks)
  "/dashboard/settings/integrations/webhooks": {
    title: "Webhooks entrantes",
    tooltip:
      "Una URL por cada formulario externo (Typeform, Tally, Framer…). Lo que llega se guarda, y los flujos que lo escuchan crean o actualizan el contacto.",
  },
  // @plantilla-hasta(webhooks)
  // @plantilla-desde(webhooks)
  "/dashboard/settings/integrations/webhooks/[endpointId]": {
    title: "Endpoint de webhooks",
    tooltip: "La URL de este endpoint, lo que llegó y lo que pasó con cada envío.",
  },
  // @plantilla-hasta(webhooks)
  "/dashboard/settings/custom-fields": {
    title: "Campos personalizados",
    tooltip: "Los datos propios que se guardan de cada contacto.",
  },
  "/dashboard/settings/estados": {
    title: "Estados del pipeline",
    tooltip:
      "Los estados que puede tener un contacto: uno del setter y uno del vendedor. El contacto muestra siempre el último que se cambió. No se borran: se archivan.",
  },
  "/dashboard/settings/papelera": {
    title: "Papelera",
    tooltip:
      "Lo que se eliminó en los últimos 30 días: ventas, pagos, agendas, servicios, grabaciones y más. Desde acá se restaura tal como estaba; pasado ese plazo se borra solo. Cada persona ve solo lo que puede eliminar.",
  },
  "/dashboard/settings/recursos": {
    title: "Banca de recursos",
    tooltip: "Textos, audios, videos, imágenes, archivos y enlaces guardados para mandar desde la bandeja con un clic, o para que el asistente los use solo.",
  },
  "/dashboard/settings/productos": {
    title: "Productos",
    tooltip: "Lo que vendes, con sus variantes y su precio en dolares. Se usan para cargar ventas y para clasificar tus ideas y piezas. Uno vendido no se borra: se pone inactivo o discontinuado. Uno sin ventas se puede eliminar.", // @plantilla-quitar(ventas)
    // @plantilla-sin(ventas): tooltip: "Lo que vendes, con sus variantes y su precio en dolares. Se usan para clasificar tus ideas y piezas. No se borran: se ponen inactivos o discontinuados.",
  },
  "/dashboard/settings/productos/[id]": {
    title: "Producto",
    tooltip: "Las variantes del producto y, en cada una, su precio vigente y el historial de precios.",
  },
  // @plantilla-desde(servicios)
  "/dashboard/clientes": {
    title: "Clientes",
    tooltip: "Los servicios de tus clientes: en qué fase están, su semáforo y su avance.",
  },
  "/dashboard/clientes/lista": {
    title: "Clientes",
    tooltip: "Una fila por cliente con al menos un servicio: su semáforo, sus entregas por revisar, su avance, su último ingreso y lo que pagó. Las fichas del cliente y del servicio se abren encima.",
  },
  "/dashboard/clientes/importar": {
    title: "Importar servicios",
    tooltip: "Carga inicial de los servicios que ya existían antes del sistema.",
  },
  "/dashboard/portal": {
    title: "Portal",
    tooltip: "Los programas del portal de tus clientes y lo que espera revisión. Los ajustes del portal están en el engranaje.",
  },
  "/dashboard/portal/ajustes": {
    title: "Ajustes del portal",
    tooltip: "La dirección del portal, desde qué email salen las invitaciones, qué dicen y cómo entran tus clientes.",
  },
  "/dashboard/portal/[productId]": {
    title: "Programa",
    tooltip: "El programa en el portal: su contenido, el calendario, la comunidad, el asistente y qué links ven los estudiantes.",
  },
  "/dashboard/portal/[productId]/ajustes": {
    title: "Ajustes del programa",
    tooltip: "Qué secciones tiene el programa en el portal, si pide aceptar términos al entrar y qué variantes dan acceso.",
  },
  "/dashboard/settings/productos/[id]/variantes/[variantId]": {
    title: "Variante",
    tooltip: "La configuración de una variante: su camino del cliente, qué pasa al cobrarse, su portal y su precio.",
  },
  // @plantilla-hasta(servicios)
  // @plantilla-desde(ventas)
  "/dashboard/afiliados": {
    title: "Afiliados",
    tooltip: "Quién trae a quién: referidos, ventas y comisiones de cada afiliado. Las reglas de asignación están en el engranaje.",
  },
  "/dashboard/afiliados/reglas": {
    title: "Reglas de afiliados",
    tooltip: "Cuándo un contacto queda asignado a un afiliado (si lo trajo o si influyó), si otro afiliado lo puede reemplazar y qué cuenta como venta y referido.",
  },
  "/dashboard/mis-links": {
    title: "Mis links",
    tooltip: "Tu código y los links de los productos para compartir. Quien entra por ellos queda como tu referido.",
  },
  // @plantilla-hasta(ventas)
  "/dashboard/settings/asignacion": {
    title: "Reglas de asignación",
    tooltip: "Cómo se asignan solos el setter, el vendedor y el referido de un contacto, con probador y simulación en seco. Lo asignado a mano nunca se pisa.",
  },
  "/dashboard/settings/actividad": {
    title: "Actividad",
    tooltip: "Todo lo que se hizo en el workspace: quién, qué y cuándo, con lo que cambió. La ve quien tiene el permiso «Ver la actividad».",
  },
  // @plantilla-desde(tareas)
  "/dashboard/tareas": {
    title: "Tareas",
    tooltip: "El trabajo pendiente del equipo: con responsable, seguidores, proyecto, fechas y dependencias. Editás desde la tabla sin abrir cada tarea; si completar una tarea atrasa a otras, te mostramos las fechas nuevas antes de mover nada.",
  },
  // @plantilla-hasta(tareas)
  // @plantilla-desde(ventas)
  "/dashboard/ventas": {
    title: "Ventas",
    tooltip: "Las ventas del negocio con su plan de pagos, su estado y de qué anuncio o publicación vinieron.",
  },
  // @plantilla-hasta(ventas)
  // @plantilla-desde(ventas)
  "/dashboard/ventas/pagos": {
    title: "Pagos",
    tooltip: "Todos los pagos de las ventas: lo que vence, lo que está moroso y lo cobrado, con su método, comisión y desfase.",
  },
  // @plantilla-hasta(ventas)
  // @plantilla-desde(ventas)
  "/dashboard/ventas/[id]": {
    title: "Venta",
    tooltip: "El detalle de una venta: sus números, el plan de pagos, los contratos y todo lo que se le hizo. Cancelar es definitivo.",
  },
  // @plantilla-hasta(ventas)
  // @plantilla-desde(finanzas)
  "/dashboard/finanzas": {
    title: "Finanzas",
    tooltip: "Cuánto entra, cuánto sale y cuánto queda: ingresos cobrados, gastos pagados, resultado y margen del período.",
  },
  // @plantilla-hasta(finanzas)
  // @plantilla-desde(finanzas)
  "/dashboard/finanzas/gastos": {
    title: "Gastos",
    tooltip: "Todo lo que pagás: facturas, suscripciones, sueldos y los gastos automáticos. Filtrá, agrupá, pagá desde la fila y exportá a CSV.",
  },
  // @plantilla-hasta(finanzas)
  // @plantilla-desde(finanzas)
  "/dashboard/finanzas/gastos/[id]": {
    title: "Gasto",
    tooltip: "El detalle de un gasto: su monto, estado, comprobante, de dónde salió y todo lo que se le hizo. Un gasto anulado ya no se puede editar.",
  },
  // @plantilla-hasta(finanzas)
  // @plantilla-desde(finanzas)
  "/dashboard/finanzas/recurrentes": {
    title: "Recurrentes",
    tooltip: "Los gastos que se repiten (suscripciones, sueldos, alquiler): cada plantilla crea sola sus gastos en la fecha que le toca.",
  },
  // @plantilla-hasta(finanzas)
  // @plantilla-desde(finanzas)
  "/dashboard/finanzas/proveedores": {
    title: "Proveedores",
    tooltip: "A quién le pagás, con lo que le pagaste en total y en el año. Un proveedor no se borra: se archiva.",
  },
  // @plantilla-hasta(finanzas)
  // @plantilla-desde(comisiones)
  "/dashboard/finanzas/comisiones": {
    title: "Comisiones",
    tooltip: "Quién cobra qué por cada pago cobrado. Elegí las que ya se pueden pagar y generá el gasto de la liquidación; un ajuste corrige a mano lo que haga falta. Quien ve solo las suyas tiene «Mis comisiones».",
  },
  // @plantilla-hasta(comisiones)
  // @plantilla-desde(comisiones)
  "/dashboard/finanzas/comisiones/reglas": {
    title: "Reglas de comisión",
    tooltip: "Cuánto cobra cada rol y en qué casos. Gana la primera regla que cumple sus condiciones; cambiarlas no toca las comisiones ya generadas.",
  },
  // @plantilla-hasta(comisiones)
};

/** Rutas que a proposito NO llevan barra superior, y por que. */
export const PAGES_WITHOUT_HEADER: Record<string, string> = {
  // @plantilla-desde(servicios)
  "/dashboard/clientes/c/[contactId]":
    "La ficha del cliente es un modal encima de Clientes (Servicios A2, ?cliente=): el link viejo solo redirige; nunca se dibuja.",
  "/dashboard/clientes/s/[serviceId]":
    "La ficha del servicio es un modal encima de Clientes (Servicios A2, ?servicio=): el link viejo solo redirige; nunca se dibuja.",
  "/dashboard/portal/clase":
    "El link «Clase» de una tarea: busca el programa de la sesión y redirige a su calendario con la clase abierta; nunca se dibuja.",
  // @plantilla-hasta(servicios)
  "/dashboard/growth":
    "Growth paso a llamarse Comentarios: solo redirige a /dashboard/comentarios; nunca se dibuja.",
  "/dashboard/agenda/configuracion":
    "Solo redirige a la seccion por defecto (Eventos); nunca se dibuja.",
  "/dashboard":
    "Redirige a /dashboard/dashboards: no llega a dibujarse.",
  "/dashboard/dashboards":
    "Solo redirige al dashboard por defecto (Meta Ads si esta conectado, si no Chat); nunca se dibuja.",
  "/dashboard/flows/[flowId]":
    "El editor de automatizaciones es un lienzo a pantalla completa con su propia barra.",
  // @plantilla-desde(disenador)
  "/dashboard/disenos/d/[id]":
    "El editor de un diseño es un lienzo a pantalla completa con su propia barra (nombre, formato, exportar y publicar).",
  "/dashboard/disenos/t/[id]":
    "El editor de una plantilla es un lienzo a pantalla completa con su propia barra y las pestañas Diseño y Generaciones.",
  // @plantilla-hasta(disenador)
  "/dashboard/channels/callback":
    "Pantalla de paso del OAuth de un canal: se cierra sola.",
  "/dashboard/settings/templates":
    "Solo redirige a la banca de recursos unificada (/dashboard/settings/recursos); nunca se dibuja.",
  "/dashboard/settings/audios":
    "Solo redirige a la banca de recursos unificada (/dashboard/settings/recursos); nunca se dibuja.",
  "/dashboard/settings/contenido":
    "Solo redirige a Productos (/dashboard/settings/productos); los pilares se mudaron a la pagina de Contenido.",
  "/dashboard/settings/background":
    "Solo redirige a Agentes IA (/dashboard/agents); las tareas de IA se mudaron ahi.",
  "/dashboard/content/[postId]":
    "Solo redirige al tablero con el drawer de esa pieza abierto (F99); nunca se dibuja.",
  "/dashboard/content/[postId]/edit":
    "Solo redirige al tablero con el drawer de esa pieza abierto (F99); nunca se dibuja.",
};

/**
 * El ⓘ de la barra de Contenido: lo que puede hacer QUIEN mira (F98).
 *
 * Es distinto para cada rol: un Member propone ideas y crea piezas, y aprobar,
 * programar y publicar es de quien tiene esos permisos. Decirlo aca evita que
 * alguien busque un boton que no esta y no sepa por que.
 */
export function contentTooltip(perms: { approve: boolean; publish: boolean; ai: boolean }, timeZoneLabel?: string): string {
  const can = ["proponés ideas", "creás y editás tus piezas"];
  if (perms.approve) can.push("aprobás ideas y piezas");
  if (perms.ai) can.push("generás el guion y los captions con IA");
  if (perms.publish) can.push("programás y publicás");

  const cannot: string[] = [];
  if (!perms.approve) cannot.push("aprobar");
  if (!perms.publish) cannot.push("programar y publicar");
  if (!perms.ai) cannot.push("generar con IA");

  const parts = [`Con tu rol ${can.join(", ")}.`];
  if (cannot.length > 0) {
    parts.push(`${cannot.join(", ")} ${cannot.length === 1 ? "es" : "son"} de quien tiene ese permiso (Owner y Admin, o un rol que lo incluya).`);
  }
  if (timeZoneLabel) parts.push(`Las horas se ven y se cargan en tu zona horaria: ${timeZoneLabel}.`);
  return parts.join(" ");
}

/** Convierte un pathname real en el patron con el que se guarda. */
export function routePattern(pathname: string): string {
  const clean = pathname.replace(/\/+$/, "") || "/dashboard";
  if (PAGE_META[clean] || PAGES_WITHOUT_HEADER[clean]) return clean;

  // Un segmento que parece un id (uuid o cualquier cosa larga sin sentido de
  // ruta) se reemplaza por su patron.
  const patterns = [...Object.keys(PAGE_META), ...Object.keys(PAGES_WITHOUT_HEADER)].filter((p) =>
    p.includes("["),
  );
  for (const pattern of patterns) {
    const regex = new RegExp(`^${pattern.replace(/\[[^\]]+\]/g, "[^/]+")}$`);
    if (regex.test(clean)) return pattern;
  }
  return clean;
}

export function pageMetaFor(pathname: string): PageMeta | null {
  return PAGE_META[routePattern(pathname)] ?? null;
}

export interface PageActionState {
  /** Las claves del rol resuelto (Owner y Admin las traen todas). */
  permissionKeys: string[];
  /** Vista elegida, para las pantallas que tienen varias. */
  view?: string;
  /** Hay algo para filtrar (si no, el filtro no se ofrece). */
  hasData?: boolean;
}

/** Lo que va a la derecha de la barra, ya filtrado por rol. */
const ACTIONS: Record<string, (state: PageActionState) => PageAction[]> = {
  // Conocimiento sale del menu (plano formularios-ui, D3): se abre con este boton. Lo ve quien tiene
  // `knowledge.view` (Owner y Admin; el Member de sistema no, igual que antes en el menu).
  "/dashboard/agents": () => [
    { id: "knowledge", label: "Conocimiento", kind: "secondary", href: "/dashboard/knowledge", permission: "knowledge.view" },
  ],
  "/dashboard/settings/integrations": () => [
    { id: "attention", label: "Requiere atencion", kind: "toggle", permissions: ["integrations.view", "integrations.manage", "channels.manage"] },
  ],
  "/dashboard/settings/team": () => [
    { id: "invite", label: "Invitar", kind: "primary", permission: "team.invite" },
  ],
  "/dashboard/content": () => [
    { id: "new_idea", label: "Nueva idea", kind: "secondary" },
    { id: "new_post", label: "Nuevo post", kind: "primary" },
  ],
  "/dashboard/contacts": () => [
    { id: "import", label: "Importar", kind: "secondary", href: "/dashboard/contacts/import", permission: "contacts.import" },
    { id: "new", label: "Nuevo contacto", kind: "primary" },
  ],
  "/dashboard/flows": () => [
    { id: "templates", label: "Plantillas", kind: "link", href: "/dashboard/flows/templates" },
    { id: "new", label: "Nuevo flow", kind: "primary" },
  ],
  // @plantilla-desde(disenador)
  // Diseñador IA: crear pide `designer.edit`; los ajustes (estilos propios y fuentes), `designer.manage`.
  "/dashboard/disenos": () => [
    { id: "settings", label: "Ajustes", kind: "link", href: "/dashboard/disenos/ajustes", permission: "designer.manage" },
    { id: "new", label: "Nuevo", kind: "primary", permission: "designer.edit" },
  ],
  // @plantilla-hasta(disenador)
  "/dashboard/sequences": () => [
    { id: "new", label: "Nueva secuencia", kind: "primary", permission: "sequences.edit" },
  ],
  "/dashboard/broadcasts": () => [{ id: "new", label: "Nuevo broadcast", kind: "primary" }],
  "/dashboard/channels": () => [
    { id: "connect", label: "Conectar canal", kind: "primary", permission: "channels.manage" },
  ],
  "/dashboard/knowledge": () => [
    { id: "upload", label: "Subir documento", kind: "primary", permission: "knowledge.edit" },
  ],
  "/dashboard/settings/custom-fields": () => [
    { id: "new", label: "Nuevo campo", kind: "primary", permission: "custom_fields.manage" },
  ],
  "/dashboard/settings/recursos": () => [
    // Banca v2 (F4): no es por cargo, es por permiso.
    { id: "new", label: "Nuevo recurso", kind: "primary", permission: "templates.manage" },
  ],
};

/**
 * Las acciones de una pantalla para quien la esta mirando.
 *
 * Devuelve solo lo que esa persona puede usar: quien no tiene el permiso no recibe la
 * accion, asi no hay que acordarse de esconderla en el JSX.
 */
export function pageActions(pathname: string, state: PageActionState): PageAction[] {
  const build = ACTIONS[routePattern(pathname)];
  if (!build) return [];
  return build(state).filter((action) => {
    if (action.permission) return state.permissionKeys.includes(action.permission);
    if (action.permissions) return action.permissions.some((key) => state.permissionKeys.includes(key));
    return true;
  });
}
