import type { DiagramBounds, DiagramJsonObject, DiagramLabel, DiagramNode, DiagramPoint, DiagramShape, DiagramSymbolDefinition, DiagramSymbolGraphic } from '@tectra-ng/diagram/model';
import { withDiagramNotation } from '@tectra-ng/diagram/model';

/** How a glyph is painted: `line` strokes in the node stroke, `solid` fills with it, `body` fills with the node fill and strokes. */
export type DiagramGlyphPaint = 'line' | 'solid' | 'body';

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function paint(kind: DiagramGlyphPaint, width = 1.5): { fill: string; stroke: string; strokeWidth: number } {
  return kind === 'solid' ? { fill: 'currentColor', stroke: 'currentColor', strokeWidth: width } : kind === 'body' ? { fill: 'nodeFill', stroke: 'currentColor', strokeWidth: width } : { fill: 'none', stroke: 'currentColor', strokeWidth: width };
}

/** A path through points, closed or open. */
const KAPPA = 0.5523;

export function glyphPath(points: readonly DiagramPoint[], closed: boolean, kind: DiagramGlyphPaint = 'line', width = 1.5): DiagramSymbolGraphic {
  return { kind: 'path', d: `${points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${n(point.x)} ${n(point.y)}`).join(' ')}${closed ? ' Z' : ''}`, ...paint(kind, width) };
}

/** A circle. */
export function glyphCircle(cx: number, cy: number, r: number, kind: DiagramGlyphPaint = 'line', width = 1.5, dash?: readonly number[]): DiagramSymbolGraphic {
  return { kind: 'ellipse', cx, cy, rx: r, ry: r, ...paint(kind, width), ...(dash ? { strokeDash: dash } : {}) };
}

/** A rectangle, rounded with `radius`. */
export function glyphRect(x: number, y: number, width: number, height: number, kind: DiagramGlyphPaint = 'body', radius = 0, stroke = 1.5, dash?: readonly number[]): DiagramSymbolGraphic {
  return { kind: 'rect', x, y, width, height, ...(radius ? { radius } : {}), ...paint(kind, stroke), ...(dash ? { strokeDash: dash } : {}) };
}

/** Glyphs drawn inside a box, scaled to it. */
export type DiagramGlyph = (box: DiagramBounds, kind: DiagramGlyphPaint) => DiagramSymbolGraphic[];

const at = (box: DiagramBounds, x: number, y: number): DiagramPoint => ({ x: box.x + box.width * x, y: box.y + box.height * y });

/** Ready glyphs drawn in a unit box: envelope, clock, lightning, triangle, chevron, page, rewind, arrow, pentagon, cross, plus, asterisk, gear, person, hand, table, wave, bars, lines, loop, plus box, page with a folded corner, cylinder. */
export const DIAGRAM_GLYPHS: Readonly<Record<string, DiagramGlyph>> = {
  envelope: (box, kind) => [
    glyphPath([at(box, 0, 0.15), at(box, 1, 0.15), at(box, 1, 0.85), at(box, 0, 0.85)], true, kind === 'solid' ? 'solid' : 'body', 1.2),
    { ...glyphPath([at(box, 0, 0.15), at(box, 0.5, 0.55), at(box, 1, 0.15)], false, 'line', 1.2), ...(kind === 'solid' ? { stroke: 'nodeFill' } : {}) },
  ],
  clock: (box) => [glyphCircle(box.x + box.width / 2, box.y + box.height / 2, box.width / 2, 'body', 1.2), glyphPath([at(box, 0.5, 0.2), at(box, 0.5, 0.5), at(box, 0.72, 0.62)], false, 'line', 1.2)],
  lightning: (box, kind) => [glyphPath([at(box, 0.05, 0.95), at(box, 0.3, 0.2), at(box, 0.6, 0.6), at(box, 0.95, 0.05), at(box, 0.7, 0.8), at(box, 0.4, 0.4)], true, kind, 1.2)],
  triangle: (box, kind) => [glyphPath([at(box, 0.5, 0.05), at(box, 0.95, 0.9), at(box, 0.05, 0.9)], true, kind, 1.2)],
  chevron: (box, kind) => [glyphPath([at(box, 0.5, 0.05), at(box, 0.9, 0.95), at(box, 0.5, 0.65), at(box, 0.1, 0.95)], true, kind, 1.2)],
  page: (box) => [glyphPath([at(box, 0.15, 0.05), at(box, 0.85, 0.05), at(box, 0.85, 0.95), at(box, 0.15, 0.95)], true, 'body', 1.2), ...[0.3, 0.5, 0.7].map((y) => glyphPath([at(box, 0.3, y), at(box, 0.7, y)], false, 'line', 1))],
  rewind: (box, kind) => [glyphPath([at(box, 0.5, 0.2), at(box, 0.5, 0.8), at(box, 0.05, 0.5)], true, kind, 1.2), glyphPath([at(box, 0.95, 0.2), at(box, 0.95, 0.8), at(box, 0.5, 0.5)], true, kind, 1.2)],
  arrow: (box, kind) => [glyphPath([at(box, 0.05, 0.35), at(box, 0.55, 0.35), at(box, 0.55, 0.1), at(box, 0.95, 0.5), at(box, 0.55, 0.9), at(box, 0.55, 0.65), at(box, 0.05, 0.65)], true, kind, 1.2)],
  pentagon: (box, kind) => [glyphPath([at(box, 0.5, 0.05), at(box, 0.95, 0.38), at(box, 0.78, 0.92), at(box, 0.22, 0.92), at(box, 0.05, 0.38)], true, kind, 1.2)],
  cross: (box) => [glyphPath([at(box, 0.15, 0.15), at(box, 0.85, 0.85)], false, 'line', 3), glyphPath([at(box, 0.85, 0.15), at(box, 0.15, 0.85)], false, 'line', 3)],
  plus: (box) => [glyphPath([at(box, 0.5, 0.1), at(box, 0.5, 0.9)], false, 'line', 3), glyphPath([at(box, 0.1, 0.5), at(box, 0.9, 0.5)], false, 'line', 3)],
  asterisk: (box) => [glyphPath([at(box, 0.5, 0.05), at(box, 0.5, 0.95)], false, 'line', 3), glyphPath([at(box, 0.1, 0.27), at(box, 0.9, 0.73)], false, 'line', 3), glyphPath([at(box, 0.9, 0.27), at(box, 0.1, 0.73)], false, 'line', 3)],
  ring: (box) => [glyphCircle(box.x + box.width / 2, box.y + box.height / 2, box.width / 2.4, 'line', 3)],
  gear: (box) => [glyphCircle(box.x + box.width / 2, box.y + box.height / 2, box.width * 0.34, 'body', 1.2), glyphCircle(box.x + box.width / 2, box.y + box.height / 2, box.width * 0.12, 'line', 1.2), ...[0, 45, 90, 135].map((angle) => {
    const rad = (angle * Math.PI) / 180;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const r1 = box.width * 0.34;
    const r2 = box.width * 0.5;
    return glyphPath([{ x: cx + Math.cos(rad) * r1, y: cy + Math.sin(rad) * r1 }, { x: cx + Math.cos(rad) * r2, y: cy + Math.sin(rad) * r2 }], false, 'line', 2);
  }), ...[180, 225, 270, 315].map((angle) => {
    const rad = (angle * Math.PI) / 180;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    return glyphPath([{ x: cx + Math.cos(rad) * box.width * 0.34, y: cy + Math.sin(rad) * box.width * 0.34 }, { x: cx + Math.cos(rad) * box.width * 0.5, y: cy + Math.sin(rad) * box.width * 0.5 }], false, 'line', 2);
  })],
  person: (box) => [glyphCircle(box.x + box.width / 2, box.y + box.height * 0.3, box.width * 0.22, 'body', 1.2), { kind: 'path', d: `M ${n(box.x + box.width * 0.1)} ${n(box.y + box.height)} Q ${n(box.x + box.width * 0.1)} ${n(box.y + box.height * 0.55)} ${n(box.x + box.width / 2)} ${n(box.y + box.height * 0.55)} Q ${n(box.x + box.width * 0.9)} ${n(box.y + box.height * 0.55)} ${n(box.x + box.width * 0.9)} ${n(box.y + box.height)} Z`, fill: 'nodeFill', stroke: 'currentColor', strokeWidth: 1.2 }],
  hand: (box) => [glyphPath([at(box, 0.05, 0.45), at(box, 0.6, 0.45), at(box, 0.6, 0.3), at(box, 0.95, 0.3), at(box, 0.95, 0.85), at(box, 0.05, 0.85)], true, 'body', 1.2), ...[0.55, 0.65, 0.75].map((y) => glyphPath([at(box, 0.6, y), at(box, 0.95, y)], false, 'line', 1))],
  table: (box) => [glyphRect(box.x, box.y + box.height * 0.1, box.width, box.height * 0.8, 'body', 0, 1.2), glyphPath([at(box, 0, 0.35), at(box, 1, 0.35)], false, 'line', 1), glyphPath([at(box, 0, 0.6), at(box, 1, 0.6)], false, 'line', 1), glyphPath([at(box, 0.3, 0.1), at(box, 0.3, 0.9)], false, 'line', 1)],
  wave: (box) => [{ kind: 'path', d: `M ${n(box.x + box.width * 0.25)} ${n(box.y)} L ${n(box.x + box.width)} ${n(box.y)} Q ${n(box.x + box.width * 0.6)} ${n(box.y + box.height * 0.5)} ${n(box.x + box.width * 0.75)} ${n(box.y + box.height)} L ${n(box.x)} ${n(box.y + box.height)} Q ${n(box.x + box.width * 0.4)} ${n(box.y + box.height * 0.5)} ${n(box.x + box.width * 0.25)} ${n(box.y)} Z`, fill: 'nodeFill', stroke: 'currentColor', strokeWidth: 1.2 }],
  bars: (box) => [0.2, 0.5, 0.8].map((x) => glyphPath([at(box, x, 0.05), at(box, x, 0.95)], false, 'line', 2)),
  lines: (box) => [0.2, 0.5, 0.8].map((y) => glyphPath([at(box, 0.05, y), at(box, 0.95, y)], false, 'line', 2)),
  loop: (box) => [{ kind: 'path', d: `M ${n(box.x + box.width * 0.85)} ${n(box.y + box.height * 0.65)} Q ${n(box.x + box.width * 0.95)} ${n(box.y)} ${n(box.x + box.width * 0.5)} ${n(box.y + box.height * 0.05)} Q ${n(box.x + box.width * 0.05)} ${n(box.y + box.height * 0.1)} ${n(box.x + box.width * 0.15)} ${n(box.y + box.height * 0.75)}`, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }, glyphPath([at(box, 0.05, 0.55), at(box, 0.15, 0.8), at(box, 0.35, 0.6)], false, 'line', 1.5)],
  'plus-box': (box) => [glyphRect(box.x, box.y, box.width, box.height, 'body', 0, 1.2), glyphPath([at(box, 0.5, 0.2), at(box, 0.5, 0.8)], false, 'line', 1.5), glyphPath([at(box, 0.2, 0.5), at(box, 0.8, 0.5)], false, 'line', 1.5)],
  document: (box) => [glyphPath([at(box, 0, 0), at(box, 0.72, 0), at(box, 1, 0.22), at(box, 1, 1), at(box, 0, 1)], true, 'body'), glyphPath([at(box, 0.72, 0), at(box, 0.72, 0.22), at(box, 1, 0.22)], false, 'line', 1.2)],
  cylinder: (box) => {
    const rx = box.width / 2;
    const ry = box.height * 0.12;
    const cx = box.x + rx;
    const lower = (y: number) =>
      `C ${n(box.x)} ${n(y + ry * KAPPA)} ${n(cx - rx * KAPPA)} ${n(y + ry)} ${n(cx)} ${n(y + ry)} C ${n(cx + rx * KAPPA)} ${n(y + ry)} ${n(box.x + box.width)} ${n(y + ry * KAPPA)} ${n(box.x + box.width)} ${n(y)}`;
    const bottom = box.y + box.height - ry;
    const rim = box.y + ry * 1.7;
    return [
      { kind: 'path', d: `M ${n(box.x)} ${n(box.y + ry)} L ${n(box.x)} ${n(bottom)} ${lower(bottom)} L ${n(box.x + box.width)} ${n(box.y + ry)} Z`, fill: 'nodeFill', stroke: 'currentColor', strokeWidth: 1.5 },
      { kind: 'ellipse', cx, cy: box.y + ry, rx, ry, fill: 'nodeFill', stroke: 'currentColor', strokeWidth: 1.5 },
      { kind: 'path', d: `M ${n(box.x)} ${n(rim)} ${lower(rim)}`, fill: 'none', stroke: 'currentColor', strokeWidth: 1 },
    ];
  },
};

/** Where the label of a notation node sits. */
export type DiagramNotationLabelPlacement = 'inside' | 'below' | 'top';

/** A node drawn by its own embedded symbol, with notation data: events, gateways, tasks, actions. */
export function createDiagramNotationSymbolNode(input: {
  readonly id: string;
  readonly pageId: string;
  readonly layerId: string;
  readonly bounds: DiagramBounds;
  readonly module: string;
  readonly data: DiagramJsonObject;
  readonly symbolId: string;
  readonly symbolName: string;
  readonly graphics: readonly DiagramSymbolGraphic[];
  readonly boundary?: DiagramShape;
  readonly label?: { readonly text: string; readonly placement: DiagramNotationLabelPlacement };
  readonly parentId?: string;
  readonly ports?: DiagramNode['ports'];
  readonly attachment?: DiagramNode['attachment'];
  readonly extensions?: DiagramJsonObject;
}): DiagramNode {
  const { bounds } = input;
  const definition: DiagramSymbolDefinition = { id: input.symbolId, name: input.symbolName, width: bounds.width, height: bounds.height, ...(input.boundary ? { boundary: input.boundary } : {}), graphics: input.graphics };
  const labels: DiagramLabel[] = !input.label?.text
    ? []
    : input.label.placement === 'inside'
      ? [{ id: `${input.id}.label`, text: input.label.text, position: { x: 0, y: 0 }, layout: 'centered-inside' }]
      : input.label.placement === 'top'
        ? [{ id: `${input.id}.label`, text: input.label.text, position: { x: 8, y: 6 }, verticalAlign: 'top' }]
        : [{ id: `${input.id}.label`, text: input.label.text, position: { x: bounds.width / 2, y: bounds.height + 6 }, align: 'center', verticalAlign: 'top' }];
  const extensions: DiagramJsonObject = withDiagramNotation(input.extensions, input.module, 1, input.data);
  return {
    id: input.id,
    type: 'symbol',
    pageId: input.pageId,
    layerId: input.layerId,
    ...(input.parentId ? { parentId: input.parentId } : {}),
    bounds,
    rotation: 0,
    ports: input.ports ?? [],
    labels,
    ...(input.attachment ? { attachment: input.attachment } : {}),
    extensions: { ...extensions, txSymbol: { id: definition.id, ...(input.boundary ? { boundary: input.boundary } : {}) }, txEmbeddedSymbol: definition as unknown as DiagramJsonObject },
  };
}
