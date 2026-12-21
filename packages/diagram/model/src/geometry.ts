import type { DiagramBounds, DiagramPoint } from './model.types';

/** A 2D affine transform `[a c e; b d f]`, the same as CSS `matrix(a, b, c, d, e, f)` and SVG transforms. */
export interface DiagramMatrix {
  /** Horizontal scale / rotation. */
  readonly a: number;
  /** Vertical skew / rotation. */
  readonly b: number;
  /** Horizontal skew / rotation. */
  readonly c: number;
  /** Vertical scale / rotation. */
  readonly d: number;
  /** Horizontal translation. */
  readonly e: number;
  /** Vertical translation. */
  readonly f: number;
}

/** The transform that changes nothing. */
export const DIAGRAM_IDENTITY: DiagramMatrix = Object.freeze({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });

/** `left × right`: applies `right` first, then `left`. */
export function multiplyDiagramMatrix(left: DiagramMatrix, right: DiagramMatrix): DiagramMatrix {
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d,
    e: left.a * right.e + left.c * right.f + left.e,
    f: left.b * right.e + left.d * right.f + left.f,
  };
}

/** The inverse transform, or `null` when the matrix cannot be inverted. */
export function invertDiagramMatrix(matrix: DiagramMatrix): DiagramMatrix | null {
  const determinant = matrix.a * matrix.d - matrix.b * matrix.c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
    return null;
  }
  return {
    a: matrix.d / determinant,
    b: -matrix.b / determinant,
    c: -matrix.c / determinant,
    d: matrix.a / determinant,
    e: (matrix.c * matrix.f - matrix.d * matrix.e) / determinant,
    f: (matrix.b * matrix.e - matrix.a * matrix.f) / determinant,
  };
}

/** Applies a transform to a point. */
export function transformDiagramPoint(matrix: DiagramMatrix, point: DiagramPoint): DiagramPoint {
  return { x: matrix.a * point.x + matrix.c * point.y + matrix.e, y: matrix.b * point.x + matrix.d * point.y + matrix.f };
}

/** Applies only the linear part of a transform (no translation) to a direction. */
export function transformDiagramVector(matrix: DiagramMatrix, vector: DiagramPoint): DiagramPoint {
  return { x: matrix.a * vector.x + matrix.c * vector.y, y: matrix.b * vector.x + matrix.d * vector.y };
}

/** A translation. */
export function translateDiagramMatrix(x: number, y: number): DiagramMatrix {
  return { a: 1, b: 0, c: 0, d: 1, e: x, f: y };
}

/** A clockwise rotation by `degrees` about a point. */
export function rotateDiagramMatrix(degrees: number, center: DiagramPoint = { x: 0, y: 0 }): DiagramMatrix {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { a: cos, b: sin, c: -sin, d: cos, e: center.x - cos * center.x + sin * center.y, f: center.y - sin * center.x - cos * center.y };
}

/** The local-to-parent transform of a node: moved to its position, rotated about its centre. */
export function nodeDiagramMatrix(bounds: DiagramBounds, rotation: number): DiagramMatrix {
  const move = translateDiagramMatrix(bounds.x, bounds.y);
  if (!rotation) {
    return move;
  }
  return multiplyDiagramMatrix(move, rotateDiagramMatrix(rotation, { x: bounds.width / 2, y: bounds.height / 2 }));
}

/** The axis-aligned box around a rectangle after a transform. */
export function transformDiagramBounds(matrix: DiagramMatrix, bounds: DiagramBounds): DiagramBounds {
  return boundsOfDiagramPoints(
    [
      { x: bounds.x, y: bounds.y },
      { x: bounds.x + bounds.width, y: bounds.y },
      { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
      { x: bounds.x, y: bounds.y + bounds.height },
    ].map((point) => transformDiagramPoint(matrix, point)),
  );
}

/** The axis-aligned box around points (an empty box at the origin for no points). */
export function boundsOfDiagramPoints(points: readonly DiagramPoint[]): DiagramBounds {
  if (points.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** The box around several boxes, or `null` for none. */
export function unionDiagramBounds(list: readonly DiagramBounds[]): DiagramBounds | null {
  if (list.length === 0) {
    return null;
  }
  return boundsOfDiagramPoints(list.flatMap((bounds) => [{ x: bounds.x, y: bounds.y }, { x: bounds.x + bounds.width, y: bounds.y + bounds.height }]));
}

/** A box grown by `amount` on every side. */
export function inflateDiagramBounds(bounds: DiagramBounds, amount: number): DiagramBounds {
  return { x: bounds.x - amount, y: bounds.y - amount, width: bounds.width + amount * 2, height: bounds.height + amount * 2 };
}

/** Whether two boxes overlap or touch. */
export function intersectsDiagramBounds(left: DiagramBounds, right: DiagramBounds): boolean {
  return left.x <= right.x + right.width && right.x <= left.x + left.width && left.y <= right.y + right.height && right.y <= left.y + left.height;
}

/** Whether a point is inside a box (edges included). */
export function containsDiagramPoint(bounds: DiagramBounds, point: DiagramPoint): boolean {
  return point.x >= bounds.x && point.x <= bounds.x + bounds.width && point.y >= bounds.y && point.y <= bounds.y + bounds.height;
}

/** Distance between two points. */
export function diagramDistance(from: DiagramPoint, to: DiagramPoint): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}
