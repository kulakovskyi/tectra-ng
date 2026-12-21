import { type DiagramModelInput, type DiagramStore, createDiagramModel, createDiagramStore, validateDiagramSymbol, withDiagramNotation } from '@tectra-ng/diagram/model';
import { DiagramActivityEditor, type DiagramActivityNode, createDiagramActivityEdge, createDiagramActivityModule, createDiagramActivityNode, createDiagramActivityNotation, diagramActivityGraphics, readDiagramActivityEdge, readDiagramActivityNode } from './activity';

function store(): DiagramStore {
  const created = createDiagramStore({ nodes: [] }, { notationModules: [createDiagramActivityModule()] });
  if (!created.ok) {
    throw new Error('store');
  }
  return created.value;
}

function issues(model: DiagramModelInput): string[] {
  const created = createDiagramModel(model);
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  return createDiagramActivityModule().validate(created.value).map((issue) => issue.message);
}

const node = (id: string, data: object, extra: object = {}) => ({ id, type: 'symbol', bounds: { x: 0, y: 0, width: 40, height: 40 }, extensions: withDiagramNotation(undefined, 'uml-activity', 1, data as never), ...extra });
const edge = (id: string, data: object, source = 'a', target = 'b') => ({ id, type: 'straight' as const, source: { kind: 'node' as const, nodeId: source }, target: { kind: 'node' as const, nodeId: target }, extensions: withDiagramNotation(undefined, 'uml-activity', 1, data as never) });
const action = (name = 'Do') => ({ kind: 'action', name });

const ALL: DiagramActivityNode[] = [
  { kind: 'action', name: 'a', call: 'B' },
  { kind: 'accept', name: 'a' },
  { kind: 'accept', name: 't', time: true },
  { kind: 'send', name: 's' },
  { kind: 'initial' },
  { kind: 'final' },
  { kind: 'flow-final' },
  { kind: 'decision', name: 'd' },
  { kind: 'merge' },
  { kind: 'fork' },
  { kind: 'join', spec: 'and' },
  { kind: 'object', name: 'o', type: 'T', state: 'ready' },
  { kind: 'pin', name: 'p', direction: 'input' },
  { kind: 'pin', name: 'p', direction: 'output' },
  { kind: 'structured', name: 'loop', mode: 'loop' },
  { kind: 'structured', name: 'plain' },
  { kind: 'note', text: 'n' },
];

describe('activity graphics and records', () => {
  it('draws every node with valid symbol graphics and labels', () => {
    for (const data of ALL) {
      expect(validateDiagramSymbol({ id: 'x', name: 'x', width: 120, height: 60, graphics: diagramActivityGraphics(data, 120, 60) }).ok).toBe(true);
      expect(createDiagramActivityNode({ id: 'n', pageId: 'p', layerId: 'l', x: 0, y: 0, data }).id).toBe('n');
    }
    expect(createDiagramActivityNode({ id: 'n', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'structured', name: 's' } }).container).toEqual({ sizing: 'fixed' });
    expect(createDiagramActivityNode({ id: 'n', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'decision' } }).labels).toEqual([]);
    expect(createDiagramActivityNode({ id: 'n', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'join' } }).labels).toEqual([]);
    const control = createDiagramActivityEdge({ id: 'e', pageId: 'p', layerId: 'l', sourceId: 'a', targetId: 'b', data: { kind: 'control', guard: 'ok', weight: '2' } });
    expect(control.labels[0].text).toBe('[ok] {weight = 2}');
    expect(createDiagramActivityEdge({ id: 'e', pageId: 'p', layerId: 'l', sourceId: 'a', targetId: 'b', data: { kind: 'object' } }).strokeDash).toEqual([6, 4]);
    expect(createDiagramActivityEdge({ id: 'e', pageId: 'p', layerId: 'l', sourceId: 'a', targetId: 'b', data: { kind: 'exception' } }).midpointAdornment?.fill).toBe('muted');
    expect(readDiagramActivityNode(control)).toBeNull();
    expect(readDiagramActivityEdge(createDiagramActivityNode({ id: 'n', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'merge' } }))).toBeNull();
  });
});

describe('activity rules', () => {
  it('rejects malformed nodes and edges', () => {
    for (const data of [{ kind: 'robot' }, { kind: 'initial', name: 'x' }, { kind: 'action', name: 5 }, { kind: 'action' }, { kind: 'note' }, { kind: 'accept', name: 'a', time: 'no' }, { kind: 'pin', name: 'p', direction: 'up' }, { kind: 'structured', name: 's', mode: 'weird' }]) {
      expect(issues({ nodes: [node('a', data)] })[0]).toContain('node data is not valid');
    }
    expect(issues({ nodes: [node('a', action()), node('b', action())], connectors: [edge('e', { kind: 'teleport' })] })[0]).toContain('edge data is not valid');
    expect(issues({ nodes: [node('a', action()), node('b', action())], connectors: [edge('e', { kind: 'control', guard: 5 })] })[0]).toContain('edge data is not valid');
  });

  it('checks pins and edges', () => {
    expect(issues({ nodes: [node('a', { kind: 'pin', name: 'p', direction: 'input' })] })[0]).toContain('border of an action');
    expect(issues({ nodes: [node('a', action()), node('p', { kind: 'pin', name: 'p', direction: 'input' }, { parentId: 'a', attachment: { nodeId: 'a', side: 'left', offset: 0.5 } })] })).toEqual([]);
    const nodes = [node('a', action()), node('b', action()), node('i', { kind: 'initial' }), node('f', { kind: 'final' }), node('o', { kind: 'object', name: 'o' }), node('n', { kind: 'note', text: 'n' }), node('d', { kind: 'decision' }), { id: 'x', type: 'rectangle', bounds: { x: 0, y: 0, width: 1, height: 1 } }];
    expect(issues({ nodes, connectors: [edge('e', { kind: 'control' })] })).toEqual([]);
    expect(issues({ nodes, connectors: [edge('e', { kind: 'control' }, 'a', 'x')] })[0]).toContain('both ends');
    expect(issues({ nodes, connectors: [edge('e', { kind: 'control' }, 'a', 'i')] })[0]).toContain('initial');
    expect(issues({ nodes, connectors: [edge('e', { kind: 'control' }, 'f', 'a')] })[0]).toContain('final');
    expect(issues({ nodes, connectors: [edge('e', { kind: 'exception' }, 'a', 'd')] })[0]).toContain('exception');
    expect(issues({ nodes, connectors: [edge('e', { kind: 'object' })] })[0]).toContain('object flow');
    expect(issues({ nodes, connectors: [edge('e', { kind: 'object' }, 'a', 'o')] })).toEqual([]);
    expect(issues({ nodes, connectors: [edge('e', { kind: 'control' }, 'n', 'a')] })[0]).toContain('notes');
  });

  it('warns about unfinished activities', () => {
    const created = createDiagramModel({
      nodes: [node('a', action('')), node('d', { kind: 'decision' }), node('m', { kind: 'merge' }), node('fork', { kind: 'fork' }), node('j', { kind: 'join' }), node('n', { kind: 'note', text: 'n' })],
      connectors: [edge('e1', { kind: 'control' }, 'a', 'd'), edge('e2', { kind: 'control' }, 'd', 'm')],
    });
    if (!created.ok) {
      throw new Error('model');
    }
    expect(createDiagramActivityModule().warnings?.(created.value).map((warning) => `${warning.id}:${warning.message}`)).toEqual([
      'a:The node has no name.',
      'a:Nothing reaches the node.',
      'd:The decision has fewer than two outgoing edges.',
      'm:The node leads nowhere.',
      'm:The merge has fewer than two incoming edges.',
      'fork:Nothing reaches the node.',
      'fork:The node leads nowhere.',
      'fork:The fork has fewer than two outgoing edges.',
      'j:Nothing reaches the node.',
      'j:The node leads nowhere.',
      'j:The join has fewer than two incoming edges.',
      ':The activity has no initial node.',
    ]);
  });
});

describe('activity editor and inspector', () => {
  it('adds nodes and pins, changes them and connects them', () => {
    const target = store();
    const editor = new DiagramActivityEditor(target);
    expect(editor.add({ data: { kind: 'action', name: 'A' }, x: 0, y: 0 }).createdIds).toEqual(['action']);
    expect(editor.add({ id: 'b', data: { kind: 'object', name: 'B' }, x: 200, y: 0 }).status).toBe('committed');
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      expect(editor.addPin('action', side, side === 'left' ? 'input' : 'output', side).status).toBe('committed');
    }
    expect(editor.addPin('action', 'x', 'input').createdIds?.[0]).toMatch(/^action-pin/);
    expect(editor.addPin('ghost', 'x', 'input').status).toBe('rejected');
    expect(editor.update('action', { name: 'Renamed', call: '' }).status).toBe('committed');
    expect(editor.connect({ sourceId: 'action', targetId: 'b', data: { kind: 'object', guard: 'g' } }).createdIds).toEqual(['action-b']);
    expect(editor.connect({ id: 'c', sourceId: 'b', targetId: 'action' }).status).toBe('committed');
    expect(editor.updateEdge('c', { guard: 'again', weight: '' }).status).toBe('committed');
    expect(editor.update('c', {}).status).toBe('rejected');
    expect(editor.updateEdge('b', {}).status).toBe('rejected');
    expect(editor.connect({ sourceId: 'b', targetId: 'ghost' }).status).toBe('rejected');
  });

  it('describes every node and edge for the inspector', () => {
    const target = store();
    const editor = new DiagramActivityEditor(target);
    ALL.filter((data) => data.kind !== 'pin').forEach((data, index) => editor.add({ id: `n${index}`, data, x: index * 150, y: 0 }));
    editor.addPin('n0', 'p', 'input', 'left', 0.5, 'pin');
    editor.connect({ id: 'c', sourceId: 'n0', targetId: 'n1', data: { kind: 'control' } });
    editor.connect({ id: 'o', sourceId: 'n0', targetId: 'n11', data: { kind: 'object' } });
    editor.connect({ id: 'x', sourceId: 'n0', targetId: 'n3', data: { kind: 'exception', type: 'Err' } });
    const notation = createDiagramActivityNotation();
    const model = target.getSnapshot();
    expect(ALL.filter((data) => data.kind !== 'pin').map((_, index) => notation.form(model, `n${index}`)?.title)).toEqual(['Action', 'Accept event', 'Accept event', 'Send signal', 'Initial node', 'Activity final', 'Flow final', 'Decision', 'Merge', 'Fork', 'Join', 'Object node', 'Structured node', 'Structured node', 'Note']);
    expect(notation.form(model, 'pin')?.title).toBe('Pin');
    expect(['c', 'o', 'x'].map((id) => notation.form(model, id)?.fields.map((field) => field.key).join(','))).toEqual(['guard,weight', 'guard', 'type']);
    expect(notation.form(model, 'nothing')).toBeNull();
    expect(notation.warnings?.(model).length).toBeGreaterThan(0);
    expect(notation.change(target, 'n0', ['name'], 'Go').status).toBe('committed');
    expect(notation.change(target, 'c', ['guard'], 'ok').status).toBe('committed');
  });
});
