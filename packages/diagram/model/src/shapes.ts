import type { DiagramJsonObject, DiagramPoint, DiagramPort } from './model.types';

/** Outline used to draw, pick and dock a node. */
export type DiagramShape = 'rectangle' | 'ellipse' | 'diamond';

const ELLIPSE_SEGMENTS = 32;

/** The outline of a node type: `ellipse` and `diamond` have their own, a symbol takes its boundary, everything else is a rectangle. */
export function diagramNodeShape(type: string, extensions?: DiagramJsonObject): DiagramShape {
  if (type === 'symbol') {
    const reference = extensions?.['txSymbol'];
    const boundary = reference && typeof reference === 'object' && !Array.isArray(reference) ? (reference as DiagramJsonObject)['boundary'] : undefined;
    return boundary === 'ellipse' || boundary === 'diamond' ? boundary : 'rectangle';
  }
  return type === 'ellipse' || type === 'diamond' ? type : 'rectangle';
}

/** Whether a node-local point lies inside the outline of a `width` × `height` shape. */
export function containsDiagramShape(shape: DiagramShape, width: number, height: number, point: DiagramPoint): boolean {
  const x = point.x - width / 2;
  const y = point.y - height / 2;
  const rx = width / 2;
  const ry = height / 2;
  switch (shape) {
    case 'ellipse':
      return (x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1 + 1e-9;
    case 'diamond':
      return Math.abs(x) / rx + Math.abs(y) / ry <= 1 + 1e-9;
    default:
      return Math.abs(x) <= rx + 1e-9 && Math.abs(y) <= ry + 1e-9;
  }
}

/**
 * The point where a ray from the shape centre towards `toward` (node-local) leaves the outline — where a connector
 * without a port docks. The centre itself is returned when `toward` is the centre.
 */
export function dockDiagramShape(shape: DiagramShape, width: number, height: number, toward: DiagramPoint): DiagramPoint {
  const cx = width / 2;
  const cy = height / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) {
    return { x: cx, y: cy };
  }
  const rx = width / 2;
  const ry = height / 2;
  let scale: number;
  switch (shape) {
    case 'ellipse':
      scale = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
      break;
    case 'diamond':
      scale = 1 / (Math.abs(dx) / rx + Math.abs(dy) / ry);
      break;
    default:
      scale = Math.min(Math.abs(dx) > 0 ? rx / Math.abs(dx) : Number.POSITIVE_INFINITY, Math.abs(dy) > 0 ? ry / Math.abs(dy) : Number.POSITIVE_INFINITY);
  }
  return { x: cx + dx * scale, y: cy + dy * scale };
}

/** The outline as a closed polygon in node-local units (ellipses use 32 segments). */
export function diagramShapePolygon(shape: DiagramShape, width: number, height: number, x = 0, y = 0): DiagramPoint[] {
  switch (shape) {
    case 'ellipse':
      return Array.from({ length: ELLIPSE_SEGMENTS }, (_, index) => {
        const angle = (index / ELLIPSE_SEGMENTS) * Math.PI * 2;
        return { x: x + width / 2 + (Math.cos(angle) * width) / 2, y: y + height / 2 + (Math.sin(angle) * height) / 2 };
      });
    case 'diamond':
      return [
        { x: x + width / 2, y },
        { x: x + width, y: y + height / 2 },
        { x: x + width / 2, y: y + height },
        { x, y: y + height / 2 },
      ];
    default:
      return [
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height },
      ];
  }
}

/** Node-local position of a port: fixed units, or fractions of the node size in `dynamic` mode. */
export function diagramPortPosition(port: DiagramPort, width: number, height: number): DiagramPoint {
  return port.mode === 'dynamic' ? { x: port.position.x * width, y: port.position.y * height } : port.position;
}

/**
 * The outward direction of a port as a unit vector in node-local space: the normal of the nearest side, so a curve
 * leaves a right-hand port to the right.
 */
export function diagramPortDirection(position: DiagramPoint, width: number, height: number): DiagramPoint {
  const distances = [
    { side: { x: -1, y: 0 }, distance: Math.abs(position.x) / Math.max(width, 1e-9) },
    { side: { x: 1, y: 0 }, distance: Math.abs(width - position.x) / Math.max(width, 1e-9) },
    { side: { x: 0, y: -1 }, distance: Math.abs(position.y) / Math.max(height, 1e-9) },
    { side: { x: 0, y: 1 }, distance: Math.abs(height - position.y) / Math.max(height, 1e-9) },
  ];
  distances.sort((left, right) => left.distance - right.distance);
  return distances[0].side;
}
