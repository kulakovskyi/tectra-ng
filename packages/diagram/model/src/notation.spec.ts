import { DIAGRAM_COMPARTMENT_LAYOUT, diagramCompartmentLayout } from './compartments';
import { createDiagramModel } from './normalize';
import { type DiagramNotationModule, checkDiagramNotationModules, diagramNotationData, diagramNotationEnvelope, diagramNotationWarnings, validateDiagramNotations, withDiagramNotation } from './notation';
import { createDiagramScene } from './scene';
import { createDiagramStore } from './store';

const strict: DiagramNotationModule = {
  id: 'demo',
  version: 2,
  validate: (model) => model.nodes.filter((node) => diagramNotationData(node, 'demo')?.['bad']).map((node) => ({ id: node.id, message: 'bad' })),
  warnings: (model) => model.nodes.filter((node) => diagramNotationData(node, 'demo')).map((node) => ({ id: node.id, message: 'unfinished' })),
};
const lenient: DiagramNotationModule = { id: 'other', version: 1, validate: () => [{ id: '', message: 'always' }] };

describe('notation envelopes', () => {
  it('reads and writes envelopes', () => {
    const extensions = withDiagramNotation({ keep: true }, 'demo', 2, { a: 1 });
    expect(extensions).toEqual({ keep: true, txNotation: { module: 'demo', version: 2, data: { a: 1 } } });
    expect(diagramNotationEnvelope({ extensions })).toEqual({ module: 'demo', version: 2, data: { a: 1 } });
    expect(diagramNotationData({ extensions }, 'other')).toBeNull();
    expect(diagramNotationEnvelope({})).toBeNull();
    expect(diagramNotationEnvelope({ extensions: { txNotation: { module: 'demo', version: 'x', data: {} } } })).toBeNull();
    expect(diagramNotationEnvelope({ extensions: { txNotation: [] } })).toBeNull();
  });

  it('checks the module list, versions, rules and warnings', () => {
    expect(checkDiagramNotationModules([strict, strict]).map((entry) => entry.path)).toEqual(['/options/notationModules/1']);
    expect(checkDiagramNotationModules(Array.from({ length: 17 }, (_, index) => ({ ...strict, id: `m${index}` })))[0].message).toContain('16');
    expect(checkDiagramNotationModules([{ ...strict, id: '' }])).toHaveLength(1);
    const created = createDiagramModel({
      pages: [{ id: 'p', name: 'P', extensions: withDiagramNotation(undefined, 'demo', 1, {}) }],
      nodes: [{ id: 'n', type: 'rectangle', bounds: { x: 0, y: 0, width: 10, height: 10 }, extensions: withDiagramNotation(undefined, 'demo', 2, { bad: true }) }],
      connectors: [{ id: 'c', type: 'straight', source: { kind: 'point', point: { x: 0, y: 0 } }, target: { kind: 'point', point: { x: 5, y: 5 } }, extensions: withDiagramNotation(undefined, 'unknown', 9, {}) }],
    });
    if (!created.ok) {
      throw new Error('model');
    }
    expect(validateDiagramNotations(created.value, [])).toEqual([]);
    expect(validateDiagramNotations(created.value, [strict, lenient]).map((entry) => entry.path)).toEqual(['/pages/p', '/n', '']);
    expect(diagramNotationWarnings(created.value, [strict, lenient])).toEqual([{ id: 'n', message: 'unfinished' }]);
  });

  it('makes the store reject changes that break a module', () => {
    expect(createDiagramStore({ nodes: [] }, { notationModules: [strict, strict] }).ok).toBe(false);
    expect(createDiagramStore({ nodes: [{ id: 'n', type: 'rectangle', bounds: { x: 0, y: 0, width: 1, height: 1 }, extensions: withDiagramNotation(undefined, 'demo', 2, { bad: true }) }] }, { notationModules: [strict] }).ok).toBe(false);
    const created = createDiagramStore({ nodes: [{ id: 'n', type: 'rectangle', bounds: { x: 0, y: 0, width: 1, height: 1 } }] }, { notationModules: [strict] });
    if (!created.ok) {
      throw new Error('store');
    }
    const result = created.value.transact({ id: 't', origin: { kind: 'user' }, commands: [{ kind: 'update', collection: 'nodes', id: 'n', changes: { extensions: withDiagramNotation(undefined, 'demo', 2, { bad: true }) } }] });
    expect(result.status).toBe('rejected');
    expect(result.diagnostics[0].code).toBe('notation-invalid');
  });
});

describe('compartment layout', () => {
  const { title, subtitle, row, padding } = DIAGRAM_COMPARTMENT_LAYOUT;

  it('stacks headings and rows and places row ports at both ends', () => {
    const layout = diagramCompartmentLayout({
      bounds: { x: 0, y: 0, width: 200, height: 0 },
      compartments: [
        { id: 'a', title: 'Entity', subtitle: 'table', rows: [{ id: 'r1', text: 'id', leftPortId: 'p1', rightPortId: 'p2' }] },
        { id: 'b', rows: [] },
        { id: 'c', title: 'Closed', collapsed: true, rows: [{ id: 'r2', text: 'x', leftPortId: 'p3', rightPortId: 'p4' }] },
        { id: 'd', collapsed: true, rows: [{ id: 'r3', text: 'y', leftPortId: 'p5' }] },
      ],
    });
    expect(layout.compartments[0].header).toEqual({ x: 0, y: 0, width: 200, height: title + subtitle });
    expect(layout.ports.get('p1')).toEqual({ x: 0, y: title + subtitle + padding + row / 2 });
    expect(layout.ports.get('p2')?.x).toBe(200);
    const closed = layout.compartments[2].header;
    expect(layout.ports.get('p3')?.y).toBe((closed?.y ?? 0) + title / 2);
    expect(layout.ports.get('p4')?.x).toBe(200);
    expect(layout.ports.get('p5')?.x).toBe(0);
    expect(layout.height).toBe(title + subtitle + padding * 2 + row + row / 2 + title + row);
    expect(diagramCompartmentLayout({ bounds: { x: 0, y: 0, width: 10, height: 10 } }).height).toBe(0);
  });

  it('moves row ports of the scene to their rows', () => {
    const created = createDiagramModel({
      nodes: [{ id: 'e', type: 'rectangle', bounds: { x: 100, y: 50, width: 200, height: 100 }, ports: [{ id: 'p', position: { x: 0, y: 0 } }], compartments: [{ id: 'c', title: 'E', rows: [{ id: 'r', text: 'id', rightPortId: 'p' }] }] }],
    });
    if (!created.ok) {
      throw new Error('model');
    }
    const port = createDiagramScene(created.value, created.value.pages[0].id).nodes.get('e')?.ports[0];
    expect(port?.world).toEqual({ x: 300, y: 50 + title + padding + row / 2 });
  });
});
