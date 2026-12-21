import { diagramAdornmentPaths, diagramLabelPlacement, diagramMarkerParts } from './connector-graphics';
import type { DiagramDecorator } from './model.types';
import { diagramPolylinePath } from './path';

const tip = { x: 100, y: 0 };
const right = { x: 1, y: 0 };
const parts = (decorator: DiagramDecorator) => diagramMarkerParts(decorator, tip, right);

describe('connector graphics', () => {
  it('draws every marker kind', () => {
    expect(parts({ kind: 'arrow', size: 10 })).toEqual([{ d: 'M 100 0 L 90 -5 L 90 5 Z', paint: 'fill' }]);
    expect(parts({ kind: 'open-arrow', size: 10 })[0]).toEqual({ d: 'M 90 -5 L 100 0 L 90 5', paint: 'stroke' });
    expect(parts({ kind: 'hollow-triangle', size: 10 })[0].paint).toBe('surface');
    expect(parts({ kind: 'diamond', size: 10 })[0].paint).toBe('fill');
    expect(parts({ kind: 'open-diamond', size: 10 })[0].paint).toBe('stroke');
    expect(parts({ kind: 'hollow-diamond', size: 10 })[0].paint).toBe('surface');
    expect(parts({ kind: 'circle', size: 10 })[0]).toMatchObject({ paint: 'fill' });
    expect(parts({ kind: 'circle', size: 10 })[0].d).toContain('A 5 5');
    expect(parts({ kind: 'open-circle', size: 10 })[0].paint).toBe('stroke');
    expect(parts({ kind: 'slash', size: 10 })[0].paint).toBe('stroke');
  });

  it('draws crow feet for each cardinality', () => {
    const count = (cardinality: DiagramDecorator['cardinality']) => parts({ kind: 'crow-foot', size: 10, cardinality }).map((part) => part.paint);
    expect(count('0..1')).toEqual(['stroke', 'surface']);
    expect(count('1..1')).toEqual(['stroke', 'stroke']);
    expect(count('0..many')).toEqual(['stroke', 'stroke', 'surface']);
    expect(count('1..many')).toEqual(['stroke', 'stroke', 'stroke']);
    expect(parts({ kind: 'crow-foot', size: 10 })).toHaveLength(2);
  });

  it('places a midpoint adornment', () => {
    const path = diagramPolylinePath([{ x: 0, y: 0 }, { x: 100, y: 0 }]);
    const result = diagramAdornmentPaths(path, { outline: [{ x: -2, y: -2 }, { x: 2, y: -2 }, { x: 0, y: 2 }], strokes: [[{ x: 0, y: 0 }, { x: 1, y: 1 }]], fill: 'surface' });
    expect(result.outline).toBe('M 48 -2 L 52 -2 L 50 2 Z');
    expect(result.strokes).toEqual(['M 50 0 L 51 1']);
    expect(diagramAdornmentPaths(path, { outline: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }], fill: 'muted' }).strokes).toEqual([]);
    const upward = diagramPolylinePath([{ x: 0, y: 100 }, { x: 0, y: 0 }]);
    expect(diagramAdornmentPaths(upward, { outline: [{ x: 4, y: 0 }, { x: 0, y: 2 }, { x: -4, y: 0 }], fill: 'line', align: 'path' }).outline).toBe('M 0 46 L 2 50 L 0 54 Z');
  });

  it('places labels along the path', () => {
    const path = diagramPolylinePath([{ x: 100, y: 0 }, { x: 0, y: 0 }]);
    const base = { id: 'l', text: 'x', position: { x: 0, y: 0 } };
    expect(diagramLabelPlacement(path, base)).toEqual({ point: { x: 50, y: 0 }, angle: 0 });
    expect(diagramLabelPlacement(path, { ...base, rotation: 5, path: { fraction: 0.25, offset: 10, tangentOffset: 2 } })).toEqual({ point: { x: 73, y: -10 }, angle: 5 });
    expect(diagramLabelPlacement(path, { ...base, path: { fraction: 0.5, rotate: 'tangent' } }).angle).toBe(180);
    expect(diagramLabelPlacement(path, { ...base, path: { fraction: 0.5, rotate: 'upright' } }).angle).toBe(0);
    const up = diagramPolylinePath([{ x: 0, y: 100 }, { x: 0, y: 0 }]);
    expect(diagramLabelPlacement(up, { ...base, path: { fraction: 0.5, rotate: 'upright' } }).angle).toBe(90);
  });
});
