import type { DiagramBounds, DiagramPoint } from '@tectra-ng/diagram/model';

const DRAWING_SIZES: Readonly<Record<string, { readonly width: number; readonly height: number }>> = {
  text: { width: 180, height: 40 },
  note: { width: 180, height: 180 },
};

export const TEXT_DRAWING_TYPES: ReadonlySet<string> = new Set(['rectangle', 'ellipse', 'diamond', 'text', 'note']);

export function drawingBoundsAt(type: string, centre: DiagramPoint): DiagramBounds {
  const size = DRAWING_SIZES[type] ?? { width: 140, height: 80 };
  return { x: centre.x - size.width / 2, y: centre.y - size.height / 2, width: size.width, height: size.height };
}
