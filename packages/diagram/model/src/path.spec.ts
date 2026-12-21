import {
  type DiagramPath,
  diagramPathBounds,
  diagramPathData,
  diagramPathEndTangent,
  diagramPathLength,
  diagramPolylinePath,
  diagramRoundedPath,
  distanceToDiagramPath,
  distanceToDiagramSegment,
  evaluateDiagramSegment,
  flattenDiagramPath,
  locateDiagramPath,
} from './path';

const curve: DiagramPath = {
  segments: [{ kind: 'cubic', from: { x: 0, y: 0 }, control1: { x: 0, y: 50 }, control2: { x: 100, y: 50 }, to: { x: 100, y: 0 } }],
};

describe('diagram paths', () => {
  it('rounds the bends of a polyline', () => {
    const corner = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    expect(diagramRoundedPath(corner, 0)).toEqual(diagramPolylinePath(corner));
    expect(diagramRoundedPath(corner.slice(0, 2), 10)).toEqual(diagramPolylinePath(corner.slice(0, 2)));
    const round = diagramRoundedPath(corner, 30);
    expect(round.segments.map((segment) => segment.kind)).toEqual(['line', 'cubic', 'line']);
    expect(round.segments[1]).toEqual({ kind: 'cubic', from: { x: 70, y: 0 }, control1: { x: 90, y: 0 }, control2: { x: 100, y: 10 }, to: { x: 100, y: 30 } });
    expect(diagramRoundedPath(corner, 500).segments.map((segment) => segment.kind)).toEqual(['line', 'cubic', 'line']);
    const straight = diagramRoundedPath([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }], 20);
    expect(straight.segments.every((segment) => segment.kind === 'line')).toBe(true);
    const tight = diagramRoundedPath([{ x: 0, y: 0 }, { x: 0.4, y: 0 }, { x: 0.4, y: 50 }], 20);
    expect(tight.segments.every((segment) => segment.kind === 'line')).toBe(true);
    const full = diagramRoundedPath([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 80, y: 40 }], 20);
    expect(full.segments.map((segment) => segment.kind)).toEqual(['line', 'cubic', 'cubic', 'line']);
  });

  it('measures and walks a polyline', () => {
    const path = diagramPolylinePath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }]);
    expect(diagramPathLength(path)).toBe(150);
    expect(locateDiagramPath(path, 0.5)).toEqual({ point: { x: 75, y: 0 }, tangent: { x: 1, y: 0 } });
    expect(locateDiagramPath(path, 1)).toEqual({ point: { x: 100, y: 50 }, tangent: { x: 0, y: 1 } });
    expect(locateDiagramPath(path, -3).point).toEqual({ x: 0, y: 0 });
    expect(diagramPathEndTangent(path, 'target')).toEqual({ x: 0, y: 1 });
    expect(diagramPathEndTangent(path, 'source')).toEqual({ x: -1, y: 0 });
    expect(diagramPathBounds(path)).toEqual({ x: 0, y: 0, width: 100, height: 50 });
    expect(diagramPathData(path)).toBe('M 0 0 L 100 0 L 100 50');
    expect(distanceToDiagramPath(path, { x: 50, y: 10 })).toBe(10);
  });

  it('handles empty and zero-length paths', () => {
    expect(locateDiagramPath({ segments: [] }, 0.5)).toEqual({ point: { x: 0, y: 0 }, tangent: { x: 1, y: 0 } });
    const dot = diagramPolylinePath([{ x: 5, y: 5 }, { x: 5, y: 5 }]);
    expect(locateDiagramPath(dot, 0.5)).toEqual({ point: { x: 5, y: 5 }, tangent: { x: 1, y: 0 } });
    expect(diagramPathEndTangent(dot, 'target')).toEqual({ x: 1, y: 0 });
    expect(diagramPathEndTangent(dot, 'source')).toEqual({ x: -1, y: 0 });
    expect(distanceToDiagramSegment({ x: 8, y: 9 }, { x: 5, y: 5 }, { x: 5, y: 5 })).toBe(5);
    expect(distanceToDiagramPath(diagramPolylinePath([{ x: 0, y: 0 }]), { x: 3, y: 4 })).toBe(Number.POSITIVE_INFINITY);
    expect(distanceToDiagramPath({ segments: [{ kind: 'line', from: { x: 0, y: 0 }, to: { x: 0, y: 0 } }] }, { x: 3, y: 4 })).toBe(5);
  });

  it('follows cubic curves', () => {
    expect(evaluateDiagramSegment(curve.segments[0], 0.5)).toEqual({ x: 50, y: 37.5 });
    expect(evaluateDiagramSegment({ kind: 'line', from: { x: 0, y: 0 }, to: { x: 10, y: 0 } }, 0.3)).toEqual({ x: 3, y: 0 });
    expect(flattenDiagramPath(curve)).toHaveLength(25);
    expect(diagramPathLength(curve)).toBeGreaterThan(100);
    const middle = locateDiagramPath(curve, 0.5);
    expect(Math.round(middle.point.x)).toBe(50);
    expect(Math.round(middle.tangent.x * 100) / 100).toBe(1);
    expect(diagramPathBounds(curve).height).toBeCloseTo(37.5, 0);
    expect(diagramPathData(curve)).toBe('M 0 0 C 0 50 100 50 100 0');
    const broken: DiagramPath = {
      segments: [
        { kind: 'line', from: { x: 0, y: 0 }, to: { x: 1, y: 0 } },
        { kind: 'line', from: { x: 5, y: 5 }, to: { x: 6, y: 5 } },
      ],
    };
    expect(diagramPathData(broken)).toBe('M 0 0 L 1 0 M 5 5 L 6 5');
  });
});
