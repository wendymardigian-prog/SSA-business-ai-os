/**
 * Duplicar pasos en el lienzo de Automatizaciones. PURO: sin React ni React Flow (trabaja sobre la forma mínima de
 * nodos y flechas), así se prueba solo.
 *
 * Reglas:
 *  - El disparador nunca se duplica (hay uno solo por automatización).
 *  - Cada copia tiene un id nuevo y sus datos se clonan en profundidad (la copia no comparte nada con el original).
 *  - Se copian solo las flechas ENTRE los pasos copiados: la copia queda suelta, para engancharla donde se quiera.
 *  - Un «Condiciones» copiado recibe ids de camino nuevos, y las flechas que salen de sus caminos se remapean.
 *  - «Crear tarea» con clave: la copia sale SIN clave (con la misma, no crearía una segunda tarea) y se avisa.
 */

export interface DupNode {
  id: string;
  type?: string;
  position: { x: number; y: number };
  data?: unknown;
  [key: string]: unknown;
}

export interface DupEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  [key: string]: unknown;
}

export interface DuplicateResult<N extends DupNode, E extends DupEdge> {
  nodes: N[];
  edges: E[];
  /** Los ids de las copias (para dejarlas seleccionadas). */
  newIds: string[];
  /** Avisos para la persona (la clave de una tarea que se sacó). */
  notices: string[];
}

export const DUPLICATE_OFFSET = { x: 48, y: 48 };
export const TASK_KEY_NOTICE = "La copia de «Crear tarea» quedó sin clave: con la misma no crearía una segunda tarea. Poné otra si la necesitás.";

const isCreateTask = (node: DupNode): boolean => {
  const actionType = (node.data as { actionType?: unknown } | undefined)?.actionType;
  return node.type === "create_task" || actionType === "create_task";
};

/**
 * Duplica los pasos `ids` (el disparador se saltea). `newNodeId` da un id nuevo por paso; `newPathId` uno por camino,
 * sin repetir los que recibe.
 */
export function duplicateNodes<N extends DupNode, E extends DupEdge>(
  nodes: ReadonlyArray<N>,
  edges: ReadonlyArray<E>,
  ids: Iterable<string>,
  makeIds: { newNodeId: () => string; newPathId: (taken: Iterable<string>) => string },
): DuplicateResult<N, E> {
  const wanted = new Set(ids);
  const originals = nodes.filter((n) => wanted.has(n.id) && n.type !== "trigger");
  const idMap = new Map<string, string>();
  const handleMap = new Map<string, Map<string, string>>();
  const notices = new Set<string>();

  const copies = originals.map((node) => {
    const newId = makeIds.newNodeId();
    idMap.set(node.id, newId);
    const data = structuredClone(node.data ?? {}) as Record<string, unknown>;

    if (node.type === "branch" && Array.isArray(data.paths)) {
      const map = new Map<string, string>();
      const taken: string[] = [];
      data.paths = (data.paths as Array<Record<string, unknown>>).map((path) => {
        const id = makeIds.newPathId(taken);
        taken.push(id);
        if (typeof path?.id === "string") map.set(path.id, id);
        return { ...path, id };
      });
      handleMap.set(node.id, map);
    }

    if (isCreateTask(node) && typeof data.sourceKey === "string" && data.sourceKey.trim() !== "") {
      delete data.sourceKey;
      notices.add(TASK_KEY_NOTICE);
    }

    const copy = {
      ...node,
      id: newId,
      data,
      position: { x: node.position.x + DUPLICATE_OFFSET.x, y: node.position.y + DUPLICATE_OFFSET.y },
      selected: true,
    } as N;
    // Lo que React Flow calcula solo (tamaño, si se arrastra) no viaja.
    delete (copy as Record<string, unknown>).dragging;
    delete (copy as Record<string, unknown>).measured;
    return copy;
  });

  const edgeCopies = edges
    .filter((e) => idMap.has(e.source) && idMap.has(e.target))
    .map((edge) => {
      const source = idMap.get(edge.source) as string;
      const target = idMap.get(edge.target) as string;
      const handles = handleMap.get(edge.source);
      const sourceHandle = edge.sourceHandle && handles?.has(edge.sourceHandle) ? handles.get(edge.sourceHandle) : edge.sourceHandle;
      return { ...edge, id: `${source}-${sourceHandle ?? "out"}-${target}`, source, target, sourceHandle, selected: false } as E;
    });

  return { nodes: copies, edges: edgeCopies, newIds: copies.map((c) => c.id), notices: [...notices] };
}
