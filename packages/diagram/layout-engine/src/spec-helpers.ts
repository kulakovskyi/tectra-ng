import type { DiagramLayoutEdge, DiagramLayoutInput, DiagramLayoutOptions, DiagramLayoutProvider, DiagramLayoutResult, DiagramLayoutUnit } from './layout.types';

export function unit(id: string, x = 0, y = 0, width = 100, height = 40, extra: Partial<DiagramLayoutUnit> = {}): DiagramLayoutUnit {
  return { id, footprint: { x, y, width, height }, fixed: false, type: 'rectangle', rotation: 0, body: { x, y, width, height }, ellipse: false, rectangle: true, ...extra };
}

export function layoutInput(units: readonly DiagramLayoutUnit[], edges: readonly (readonly [string, string] | DiagramLayoutEdge)[] = [], options: DiagramLayoutOptions = {}, extra: Partial<DiagramLayoutInput> = {}): DiagramLayoutInput {
  return {
    version: 1,
    requestId: 'r1',
    revision: 1,
    pageId: 'page',
    options,
    units,
    edges: edges.map((edge, index) => ('id' in edge ? edge : { id: `e${index}`, source: edge[0], target: edge[1] })),
    ...extra,
  };
}

export function drain(provider: DiagramLayoutProvider, input: DiagramLayoutInput): { result: DiagramLayoutResult; phases: string[] } {
  const generator = provider.create(input);
  const phases: string[] = [];
  for (;;) {
    const next = generator.next();
    if (next.done) {
      return { result: next.value, phases };
    }
    phases.push(next.value.phase);
  }
}
