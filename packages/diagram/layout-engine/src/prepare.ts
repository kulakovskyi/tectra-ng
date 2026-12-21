import { type DiagramBounds, type DiagramEditor, type DiagramLabel, type DiagramPoint, type DiagramScene, type DiagramSceneNode, type DiagramStore, boundsOfDiagramPoints, invertDiagramMatrix, transformDiagramPoint } from '@tectra-ng/diagram/model';
import type { DiagramLayoutEdge, DiagramLayoutInput, DiagramLayoutOptions, DiagramLayoutUnit } from './layout.types';
import { fail } from './support';

/** Most units and connectors a layout run captures. */
export const DIAGRAM_LAYOUT_LIMITS = Object.freeze({ units: 10_000, edges: 40_000 });

function labelSize(labels: readonly DiagramLabel[]): { width: number; height: number } | undefined {
  let width = 0;
  let height = 0;
  for (const label of labels) {
    const size = label.font?.size ?? 13;
    const lines = label.text.split('\n');
    width = Math.max(width, Math.max(...lines.map((line) => line.length)) * size * 0.6 + 8);
    height = Math.max(height, lines.length * size * 1.4 + 4);
  }
  return width > 0 ? { width, height } : undefined;
}

function corners(box: DiagramBounds): DiagramPoint[] {
  return [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y },
    { x: box.x, y: box.y + box.height },
    { x: box.x + box.width, y: box.y + box.height },
  ];
}

/**
 * Captures what a layout reads from the active page (or an expanded container with `parentId`): top-level units with their
 * footprints, fixed flags and the connectors between them. Throws an `Error` whose `name` is a diagnostic code when the scope
 * cannot be arranged; commits nothing.
 */
export function prepareDiagramLayout(store: DiagramStore, scene: DiagramScene, options: DiagramLayoutOptions, requestId: string, editor?: DiagramEditor | null): DiagramLayoutInput {
  let toScope = (point: DiagramPoint) => point;
  let unitIds: string[];
  let container: DiagramLayoutInput['container'];
  const visible = (node: DiagramSceneNode | undefined): node is DiagramSceneNode => !!node && node.hidden === null && !node.node.attachment;
  if (options.parentId !== undefined) {
    const parent = scene.nodes.get(options.parentId);
    if (!parent || parent.hidden !== null) {
      fail('invalid-input', `${options.parentId} is not a visible node of the page.`, [options.parentId]);
    }
    if (!parent.node.container || parent.node.container.collapsed || parent.node.pool || parent.node.laneOf) {
      fail('invalid-input', `${options.parentId} is not an expanded container.`, [options.parentId]);
    }
    const inverse = invertDiagramMatrix(parent.transform);
    if (!inverse) {
      fail('invalid-input', `${options.parentId} cannot be inverted.`, [options.parentId]);
    }
    toScope = (point) => transformDiagramPoint(inverse, point);
    unitIds = parent.childIds.filter((id) => visible(scene.nodes.get(id)));
    const padding = parent.node.container.padding ?? 12;
    container = {
      id: parent.id,
      inner: parent.sizeSource === 'children' ? null : { x: padding, y: padding, width: Math.max(0, parent.node.bounds.width - padding * 2), height: Math.max(0, parent.node.bounds.height - padding * 2) },
    };
  } else {
    unitIds = [...scene.nodes.values()].filter((node) => !node.node.parentId && visible(node)).map((node) => node.id);
  }
  const order = new Map(store.getOrder('nodes').map((id, index) => [id, index]));
  unitIds.sort((left, right) => (order.get(left) ?? 0) - (order.get(right) ?? 0));
  const connectors = [...scene.connectors.values()].filter((connector) => connector.hidden === null);
  if (unitIds.length > DIAGRAM_LAYOUT_LIMITS.units || connectors.length > DIAGRAM_LAYOUT_LIMITS.edges) {
    fail('budget', 'A layout run takes at most 10,000 nodes and 40,000 connectors.');
  }
  const unitOf = new Map<string, string>();
  const units: DiagramLayoutUnit[] = [];
  const pins = new Set(options.pinnedIds ?? []);
  const pinnedUnits = new Set<string>();
  for (const id of unitIds) {
    const root = scene.nodes.get(id) as DiagramSceneNode;
    const points: DiagramPoint[] = [];
    const stack = [root];
    while (stack.length > 0) {
      const node = stack.pop() as DiagramSceneNode;
      unitOf.set(node.id, id);
      if (pins.has(node.id)) {
        pinnedUnits.add(id);
      }
      if (node.hidden === null) {
        points.push(...corners(node.worldBounds).map(toScope));
        for (const port of node.ports) {
          points.push(toScope(port.world));
        }
      }
      for (const child of node.childIds) {
        const next = scene.nodes.get(child);
        if (next) {
          stack.push(next);
        }
      }
    }
    const node = root.node;
    units.push({
      id,
      footprint: boundsOfDiagramPoints(points),
      fixed: false,
      type: node.type,
      rotation: node.rotation,
      body: node.bounds,
      ellipse: root.shape === 'ellipse' && node.ports.length === 0 && root.childIds.length === 0 && !node.container,
      rectangle: root.shape === 'rectangle' && root.childIds.length === 0 && !node.container,
    });
  }
  for (const id of pins) {
    if (!unitOf.has(id)) {
      fail('invalid-input', `pinnedIds names ${id}, which is not a visible node of the arranged scope.`, [id]);
    }
  }
  const finalUnits = units.map((unit) => ({ ...unit, fixed: pinnedUnits.has(unit.id) || (!!editor && editor.blocked(unit.id, 'move') !== null) }));
  const vertical = options.direction === undefined || options.direction === 'down' || options.direction === 'up';
  const unitById = new Map(finalUnits.map((unit) => [unit.id, unit]));
  const orderOf = (unitId: string, point: DiagramPoint | undefined): number | undefined => {
    if (!point) {
      return undefined;
    }
    const box = (unitById.get(unitId) as DiagramLayoutUnit).footprint;
    const local = toScope(point);
    const value = vertical ? (local.x - box.x) / Math.max(box.width, 1) : (local.y - box.y) / Math.max(box.height, 1);
    return Math.min(1, Math.max(0, value));
  };
  const connectorOrder = new Map(store.getOrder('connectors').map((id, index) => [id, index]));
  const edges: DiagramLayoutEdge[] = [];
  for (const connector of connectors.sort((left, right) => (connectorOrder.get(left.id) ?? 0) - (connectorOrder.get(right.id) ?? 0))) {
    const source = connector.source.nodeId ? unitOf.get(connector.source.nodeId) : undefined;
    const target = connector.target.nodeId ? unitOf.get(connector.target.nodeId) : undefined;
    if (!source || !target || source === target) {
      continue;
    }
    const label = labelSize(connector.connector.labels);
    edges.push({
      id: connector.id,
      source,
      target,
      ...(connector.source.portId ? { sourceOrder: orderOf(source, connector.source.point) } : {}),
      ...(connector.target.portId ? { targetOrder: orderOf(target, connector.target.point) } : {}),
      ...(label ? { label } : {}),
    });
  }
  return {
    version: 1,
    requestId,
    revision: store.revision,
    pageId: scene.pageId,
    options,
    units: finalUnits,
    edges,
    ...(container ? { container } : {}),
  };
}
