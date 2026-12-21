import {
  DIAGRAM_IDENTITY,
  boundsOfDiagramPoints,
  containsDiagramPoint,
  diagramDistance,
  inflateDiagramBounds,
  intersectsDiagramBounds,
  invertDiagramMatrix,
  multiplyDiagramMatrix,
  nodeDiagramMatrix,
  rotateDiagramMatrix,
  transformDiagramBounds,
  transformDiagramPoint,
  transformDiagramVector,
  translateDiagramMatrix,
  unionDiagramBounds,
} from './geometry';
import {
  containsDiagramShape,
  diagramNodeShape,
  diagramPortDirection,
  diagramPortPosition,
  diagramShapePolygon,
  dockDiagramShape,
} from './shapes';

const close = (point: { x: number; y: number }) => ({ x: Math.round(point.x * 1000) / 1000, y: Math.round(point.y * 1000) / 1000 });

describe('diagram geometry', () => {
  it('multiplies, inverts and applies matrices', () => {
    const move = translateDiagramMatrix(10, 20);
    const turn = rotateDiagramMatrix(90);
    const both = multiplyDiagramMatrix(move, turn);
    expect(close(transformDiagramPoint(both, { x: 1, y: 0 }))).toEqual({ x: 10, y: 21 });
    expect(close(transformDiagramVector(both, { x: 1, y: 0 }))).toEqual({ x: 0, y: 1 });
    const inverse = invertDiagramMatrix(both);
    expect(inverse && close(transformDiagramPoint(inverse, { x: 10, y: 21 }))).toEqual({ x: 1, y: 0 });
    expect(invertDiagramMatrix({ a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 })).toBeNull();
    expect(multiplyDiagramMatrix(DIAGRAM_IDENTITY, move)).toEqual(move);
  });

  it('rotates a node about its centre', () => {
    const bounds = { x: 100, y: 100, width: 40, height: 20 };
    expect(nodeDiagramMatrix(bounds, 0)).toEqual(translateDiagramMatrix(100, 100));
    const matrix = nodeDiagramMatrix(bounds, 90);
    expect(close(transformDiagramPoint(matrix, { x: 20, y: 10 }))).toEqual({ x: 120, y: 110 });
    expect(close(transformDiagramPoint(rotateDiagramMatrix(180, { x: 5, y: 5 }), { x: 0, y: 0 }))).toEqual({ x: 10, y: 10 });
    const box = transformDiagramBounds(matrix, { x: 0, y: 0, width: 40, height: 20 });
    expect({ ...box, ...close(box) }).toMatchObject({ x: 110, y: 90 });
    expect(Math.round(box.width)).toBe(20);
  });

  it('measures and combines boxes', () => {
    expect(boundsOfDiagramPoints([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    expect(unionDiagramBounds([])).toBeNull();
    expect(unionDiagramBounds([{ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: -5, width: 5, height: 5 }])).toEqual({ x: 0, y: -5, width: 25, height: 15 });
    expect(inflateDiagramBounds({ x: 0, y: 0, width: 10, height: 10 }, 2)).toEqual({ x: -2, y: -2, width: 14, height: 14 });
    expect(intersectsDiagramBounds({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 10, width: 1, height: 1 })).toBe(true);
    expect(intersectsDiagramBounds({ x: 0, y: 0, width: 10, height: 10 }, { x: 11, y: 0, width: 1, height: 1 })).toBe(false);
    expect(containsDiagramPoint({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0 })).toBe(true);
    expect(containsDiagramPoint({ x: 0, y: 0, width: 10, height: 10 }, { x: 0, y: 11 })).toBe(false);
    expect(diagramDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});

describe('diagram shapes', () => {
  it('maps node types to outlines', () => {
    expect(diagramNodeShape('ellipse')).toBe('ellipse');
    expect(diagramNodeShape('diamond')).toBe('diamond');
    expect(diagramNodeShape('task')).toBe('rectangle');
  });

  it('tests points against each outline', () => {
    expect(containsDiagramShape('rectangle', 100, 50, { x: 99, y: 1 })).toBe(true);
    expect(containsDiagramShape('rectangle', 100, 50, { x: 101, y: 1 })).toBe(false);
    expect(containsDiagramShape('ellipse', 100, 50, { x: 50, y: 1 })).toBe(true);
    expect(containsDiagramShape('ellipse', 100, 50, { x: 2, y: 2 })).toBe(false);
    expect(containsDiagramShape('diamond', 100, 50, { x: 50, y: 25 })).toBe(true);
    expect(containsDiagramShape('diamond', 100, 50, { x: 10, y: 5 })).toBe(false);
  });

  it('docks on the outline towards a point', () => {
    expect(dockDiagramShape('rectangle', 100, 50, { x: 500, y: 25 })).toEqual({ x: 100, y: 25 });
    expect(dockDiagramShape('rectangle', 100, 50, { x: 50, y: -100 })).toEqual({ x: 50, y: 0 });
    expect(dockDiagramShape('rectangle', 100, 50, { x: 50, y: 25 })).toEqual({ x: 50, y: 25 });
    expect(close(dockDiagramShape('ellipse', 100, 50, { x: 50, y: 500 }))).toEqual({ x: 50, y: 50 });
    expect(close(dockDiagramShape('diamond', 100, 50, { x: 150, y: 75 }))).toEqual({ x: 75, y: 37.5 });
  });

  it('lists outline polygons', () => {
    expect(diagramShapePolygon('rectangle', 10, 20, 1, 2)).toEqual([{ x: 1, y: 2 }, { x: 11, y: 2 }, { x: 11, y: 22 }, { x: 1, y: 22 }]);
    expect(diagramShapePolygon('diamond', 10, 20)).toEqual([{ x: 5, y: 0 }, { x: 10, y: 10 }, { x: 5, y: 20 }, { x: 0, y: 10 }]);
    expect(diagramShapePolygon('ellipse', 10, 20)).toHaveLength(32);
  });

  it('places ports and finds their outward side', () => {
    expect(diagramPortPosition({ id: 'p', position: { x: 1, y: 0.5 }, mode: 'dynamic' }, 100, 40)).toEqual({ x: 100, y: 20 });
    expect(diagramPortPosition({ id: 'p', position: { x: 7, y: 8 } }, 100, 40)).toEqual({ x: 7, y: 8 });
    expect(diagramPortDirection({ x: 100, y: 20 }, 100, 40)).toEqual({ x: 1, y: 0 });
    expect(diagramPortDirection({ x: 0, y: 20 }, 100, 40)).toEqual({ x: -1, y: 0 });
    expect(diagramPortDirection({ x: 50, y: 0 }, 100, 40)).toEqual({ x: 0, y: -1 });
    expect(diagramPortDirection({ x: 50, y: 40 }, 100, 40)).toEqual({ x: 0, y: 1 });
  });
});
