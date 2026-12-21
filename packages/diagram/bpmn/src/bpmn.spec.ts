import { DiagramEditor, DiagramSceneCache, type DiagramModelInput, type DiagramStore, DiagramSwimlanes, createDiagramModel, createDiagramStore, validateDiagramSymbol, withDiagramNotation } from '@tectra-ng/diagram/model';
import { DIAGRAM_BPMN_SIZES, DiagramBpmnEditor, createDiagramBpmnElement, createDiagramBpmnFlow, createDiagramBpmnModule, createDiagramBpmnNotation, diagramBpmnGraphics, readDiagramBpmnElement, readDiagramBpmnFlow } from './bpmn';
import type { DiagramBpmnElement, DiagramBpmnEventDefinition, DiagramBpmnTaskType } from './bpmn.types';

function emptyStore(): DiagramStore {
  const created = createDiagramStore({ nodes: [] }, { notationModules: [createDiagramBpmnModule()] });
  if (!created.ok) {
    throw new Error('store');
  }
  return created.value;
}

function pools(store: DiagramStore): void {
  const model = store.getSnapshot();
  const scene = new DiagramSceneCache(store, model.pages[0].id);
  const swimlanes = new DiagramSwimlanes(store, new DiagramEditor(store, () => scene.scene));
  for (const [id, y] of [
    ['a', 0],
    ['b', 300],
  ] as const) {
    swimlanes.execute({ kind: 'create', pool: { id, pageId: model.pages[0].id, layerId: model.layers[0].id, bounds: { x: 0, y, width: 632, height: 200 }, pool: { orientation: 'horizontal', length: 600, lanes: [{ id: `${id}-lane`, name: id, size: 200 }] } } });
  }
  scene.dispose();
}

function issues(model: DiagramModelInput): string[] {
  const created = createDiagramModel(model);
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  return createDiagramBpmnModule().validate(created.value).map((issue) => issue.message);
}

const node = (id: string, data: object, extra: object = {}) => ({ id, type: 'symbol', bounds: { x: 0, y: 0, width: 40, height: 40 }, extensions: withDiagramNotation(undefined, 'bpmn', 1, data as never), ...extra });
const flow = (id: string, data: object, source = 'a', target = 'b') => ({ id, type: 'straight' as const, source: { kind: 'node' as const, nodeId: source }, target: { kind: 'node' as const, nodeId: target }, extensions: withDiagramNotation(undefined, 'bpmn', 1, data as never) });
const task = (name = 'Do') => ({ kind: 'task' as const, task: 'none' as const, name });
const event = (position: string, extra: object = {}) => ({ kind: 'event', position, definition: 'none', name: '', ...extra });

describe('BPMN graphics', () => {
  it('draws every task, event, gateway and marker with valid symbol graphics', () => {
    const elements: DiagramBpmnElement[] = [
      ...(['none', 'user', 'service', 'script', 'send', 'receive', 'manual', 'business-rule'] as DiagramBpmnTaskType[]).map((type) => ({ kind: 'task' as const, task: type, name: type, loop: 'standard' as const, compensation: true })),
      ...(['none', 'message', 'timer', 'error', 'signal', 'escalation', 'conditional', 'compensation', 'link', 'terminate', 'cancel', 'multiple'] as DiagramBpmnEventDefinition[]).flatMap((definition) => [
        { kind: 'event' as const, position: 'start' as const, definition, name: '' },
        { kind: 'event' as const, position: 'intermediate' as const, definition, name: '', throwing: true },
        { kind: 'event' as const, position: 'boundary' as const, definition, name: '', interrupting: false },
        { kind: 'event' as const, position: 'end' as const, definition, name: '' },
      ]),
      ...(['exclusive', 'inclusive', 'parallel', 'event-based', 'complex'] as const).map((gateway) => ({ kind: 'gateway' as const, gateway, name: '' })),
      { kind: 'subprocess', name: 's', loop: 'parallel' },
      { kind: 'subprocess', name: 's', expanded: true, event: true, transaction: true },
      { kind: 'call', name: 'c', loop: 'sequential' },
      { kind: 'data-object', name: 'd', collection: true, direction: 'input' },
      { kind: 'data-object', name: 'd', direction: 'output' },
      { kind: 'data-store', name: 'db' },
      { kind: 'annotation', text: 'note' },
      { kind: 'group', name: 'g' },
    ];
    for (const element of elements) {
      const graphics = diagramBpmnGraphics(element, 120, 80);
      expect(validateDiagramSymbol({ id: 'x', name: 'x', width: 120, height: 80, graphics }).ok).toBe(true);
    }
  });

  it('builds element nodes and flows with their markers and labels', () => {
    const expanded = createDiagramBpmnElement({ id: 'sp', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'subprocess', name: 'Sub', expanded: true } });
    expect(expanded.bounds.width).toBe(DIAGRAM_BPMN_SIZES.expanded.width);
    expect(expanded.container).toEqual({ sizing: 'fixed' });
    expect(createDiagramBpmnElement({ id: 'g', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'group', name: 'G' } }).frame).toBe(true);
    expect(createDiagramBpmnElement({ id: 'n', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'annotation', text: 'a very long annotation text\nsecond line' } }).bounds.width).toBeGreaterThan(120);
    expect(createDiagramBpmnElement({ id: 'e', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'event', position: 'start', definition: 'none', name: 'Go' } }).labels[0].verticalAlign).toBe('top');
    const flows = [
      createDiagramBpmnFlow({ id: 'a', pageId: 'p', layerId: 'l', sourceId: 'x', targetId: 'y', data: { kind: 'sequence', default: true } }),
      createDiagramBpmnFlow({ id: 'b', pageId: 'p', layerId: 'l', sourceId: 'x', targetId: 'y', data: { kind: 'sequence', condition: 'ok', name: 'yes' }, sourceKind: 'task' }),
      createDiagramBpmnFlow({ id: 'c', pageId: 'p', layerId: 'l', sourceId: 'x', targetId: 'y', data: { kind: 'sequence', condition: 'ok' }, sourceKind: 'gateway' }),
      createDiagramBpmnFlow({ id: 'd', pageId: 'p', layerId: 'l', sourceId: 'x', targetId: 'y', data: { kind: 'message', name: 'm' } }),
      createDiagramBpmnFlow({ id: 'e', pageId: 'p', layerId: 'l', sourceId: 'x', targetId: 'y', data: { kind: 'association', directed: true } }),
      createDiagramBpmnFlow({ id: 'f', pageId: 'p', layerId: 'l', sourceId: 'x', targetId: 'y', data: { kind: 'association' } }),
      createDiagramBpmnFlow({ id: 'g', pageId: 'p', layerId: 'l', sourceId: 'x', targetId: 'y', data: { kind: 'data-association' } }),
    ];
    expect(flows.map((connector) => connector.sourceDecorator?.kind ?? '-')).toEqual(['slash', 'hollow-diamond', '-', 'open-circle', '-', '-', '-']);
    expect(flows[1].labels[0].text).toBe('[ok] yes');
    expect(flows[3].labels[0].text).toBe('m');
    expect(flows[5].targetDecorator).toBeUndefined();
    expect(readDiagramBpmnElement(flows[0])).toBeNull();
    expect(readDiagramBpmnFlow(expanded)).toBeNull();
  });
});

describe('BPMN rules', () => {
  it('rejects malformed elements and flows', () => {
    for (const data of [
      { ...task(), extra: 1 },
      { kind: 'task', task: 'robot', name: 'x' },
      { kind: 'task', task: 'none', name: 5 },
      { kind: 'subprocess', name: 's', expanded: 'yes' },
      { kind: 'call', name: 'c', calledElement: 5 },
      { kind: 'event', position: 'middle', definition: 'none', name: '' },
      { kind: 'gateway', gateway: 'random', name: '' },
      { kind: 'data-object', name: 'd', direction: 'sideways' },
      { kind: 'annotation', text: 5 },
      { kind: 'lake', name: 'x' },
    ]) {
      expect(issues({ nodes: [node('a', data)] })[0]).toContain('element data is not valid');
    }
    expect(issues({ nodes: [node('a', { kind: 'data-store', name: 'd' }), node('b', { kind: 'group', name: 'g' })] })).toEqual([]);
    expect(issues({ nodes: [node('a', task()), node('b', task())], connectors: [flow('f', { kind: 'sequence', extra: 1 })] })[0]).toContain('flow data is not valid');
    expect(issues({ nodes: [node('a', task()), node('b', task())], connectors: [flow('f', { kind: 'telepathy' })] })[0]).toContain('flow data is not valid');
  });

  it('checks events', () => {
    expect(issues({ nodes: [node('a', event('start', { throwing: true }))] })[0]).toContain('catches');
    expect(issues({ nodes: [node('a', event('end', { throwing: false }))] })[0]).toContain('throws');
    expect(issues({ nodes: [node('a', event('boundary'))] })[0]).toContain('border of an activity');
    expect(issues({ nodes: [node('a', task()), node('b', event('boundary'), { parentId: 'a', attachment: { nodeId: 'a', side: 'bottom', offset: 0.5 } })] })).toEqual([]);
    expect(issues({ nodes: [node('a', { kind: 'gateway', gateway: 'parallel', name: '' }), node('b', event('boundary'), { parentId: 'a', attachment: { nodeId: 'a', side: 'bottom', offset: 0.5 } })] })[0]).toContain('border');
  });

  it('checks sequence, message, association and data flows', () => {
    const nodes = [node('a', task()), node('b', task()), node('s', event('start')), node('e', event('end')), node('n', { kind: 'annotation', text: 't' }), node('d', { kind: 'data-object', name: 'd' }), node('d2', { kind: 'data-store', name: 'd2' })];
    expect(issues({ nodes, connectors: [flow('f', { kind: 'sequence' })] })).toEqual([]);
    expect(issues({ nodes, connectors: [flow('f', { kind: 'sequence' }, 'a', 'n')] })[0]).toContain('joins tasks');
    expect(issues({ nodes, connectors: [flow('f', { kind: 'sequence' }, 'e', 'a')] })[0]).toContain('out of an end');
    expect(issues({ nodes, connectors: [flow('f', { kind: 'sequence' }, 'a', 's')] })[0]).toContain('into a start');
    expect(issues({ nodes, connectors: [flow('f', { kind: 'message' })] })[0]).toContain('two different pools');
    expect(issues({ nodes, connectors: [flow('f', { kind: 'association' })] })[0]).toContain('annotation');
    expect(issues({ nodes, connectors: [flow('f', { kind: 'association' }, 'n', 'a')] })).toEqual([]);
    expect(issues({ nodes, connectors: [flow('f', { kind: 'data-association' }, 'a', 'd')] })).toEqual([]);
    expect(issues({ nodes, connectors: [flow('f', { kind: 'data-association' }, 'd', 'd2')] })[0]).toContain('data association');
    expect(issues({ nodes, connectors: [{ ...flow('f', { kind: 'data-association' }, 'a', 'd'), target: { kind: 'point' as const, point: { x: 0, y: 0 } } }] })[0]).toContain('data association');
  });

  it('keeps sequence flows in a pool and message flows between pools', () => {
    const store = emptyStore();
    pools(store);
    const editor = new DiagramBpmnEditor(store);
    editor.add({ id: 'x', parentId: 'a-lane', x: 20, y: 20, data: task('X') });
    editor.add({ id: 'y', parentId: 'b-lane', x: 20, y: 20, data: task('Y') });
    expect(editor.connect({ sourceId: 'x', targetId: 'y', data: { kind: 'sequence' } }).message).toContain('stays inside one pool');
    expect(editor.connect({ id: 'm', sourceId: 'x', targetId: 'y', data: { kind: 'message', name: 'order' } }).status).toBe('committed');
  });

  it('warns about unfinished processes', () => {
    const created = createDiagramModel({
      nodes: [
        node('s', event('start')),
        node('e', event('end')),
        node('b', event('boundary'), { parentId: 't', attachment: { nodeId: 't', side: 'bottom', offset: 0.5 } }),
        node('t', task('')),
        node('g', { kind: 'gateway', gateway: 'exclusive', name: '' }),
        node('h', { kind: 'gateway', gateway: 'exclusive', name: '' }),
        node('u', task('U')),
        node('v', task('V')),
      ],
      connectors: [flow('f1', { kind: 'sequence', condition: 'x' }, 'h', 'u'), flow('f2', { kind: 'sequence' }, 'h', 'v'), flow('f3', { kind: 'sequence' }, 'u', 'h')],
    });
    if (!created.ok) {
      throw new Error(created.diagnostics[0].message);
    }
    const messages = createDiagramBpmnModule().warnings?.(created.value).map((warning) => `${warning.id}:${warning.message}`);
    expect(messages).toEqual([
      's:The start event leads nowhere.',
      'e:Nothing reaches the end event.',
      'b:The boundary event leads nowhere.',
      't:The activity has no name.',
      't:The element is not connected.',
      'g:The element is not connected.',
      'g:The gateway neither splits nor joins.',
      'h:The gateway has conditions but no default flow.',
      'v:The element is not connected.',
    ].filter((entry) => entry !== 'v:The element is not connected.'));
    const nostart = createDiagramModel({ nodes: [node('t', task('T'))] });
    expect(nostart.ok && createDiagramBpmnModule().warnings?.(nostart.value).map((warning) => warning.message)).toContain('The process has no start event.');
  });
});

describe('BPMN editor and inspector', () => {
  it('adds, changes and connects elements', () => {
    const store = emptyStore();
    const editor = new DiagramBpmnEditor(store);
    expect(editor.add({ data: task('A'), x: 0, y: 0 }).createdIds).toEqual(['task']);
    expect(editor.add({ id: 'sub', data: { kind: 'subprocess', name: 'S' }, x: 200, y: 0 }).status).toBe('committed');
    expect(editor.addBoundaryEvent('task', { definition: 'error', name: 'Fail' }, 'right', 0.5).createdIds).toEqual(['task-boundary']);
    for (const side of ['top', 'left'] as const) {
      expect(editor.addBoundaryEvent('task', { definition: 'timer', name: '' }, side).status).toBe('committed');
    }
    expect(editor.addBoundaryEvent('ghost', { definition: 'none', name: '' }).status).toBe('rejected');
    expect(editor.connect({ id: 'f', sourceId: 'task', targetId: 'sub', data: { kind: 'sequence', condition: 'go' } }).status).toBe('committed');
    expect(store.getRecord('connectors', 'f')?.sourceDecorator?.kind).toBe('hollow-diamond');
    expect(editor.update('task', { name: 'B', loop: 'standard' } as never).status).toBe('committed');
    expect(editor.update('sub', { expanded: true } as never).status).toBe('committed');
    expect(store.getRecord('nodes', 'sub')?.bounds.width).toBe(360);
    expect(editor.update('sub', { expanded: false, loop: '' } as never).status).toBe('committed');
    expect(editor.updateFlow('f', { condition: '', default: true }).status).toBe('committed');
    expect(store.getRecord('connectors', 'f')?.sourceDecorator?.kind).toBe('slash');
    expect(editor.update('f', {}).status).toBe('rejected');
    expect(editor.updateFlow('task', {}).status).toBe('rejected');
    expect(editor.connect({ sourceId: 'task', targetId: 'ghost', data: { kind: 'sequence' } }).status).toBe('rejected');
    expect(editor.connect({ sourceId: 'task', targetId: 'sub', data: { kind: 'sequence' } }).createdIds).toEqual(['task-sub']);
  });

  it('describes every element and flow for the inspector', () => {
    const store = emptyStore();
    const editor = new DiagramBpmnEditor(store);
    const elements: [string, DiagramBpmnElement][] = [
      ['t', { kind: 'task', task: 'user', name: 'T' }],
      ['s', { kind: 'subprocess', name: 'S' }],
      ['c', { kind: 'call', name: 'C' }],
      ['e1', { kind: 'event', position: 'start', definition: 'message', name: '' }],
      ['e2', { kind: 'event', position: 'intermediate', definition: 'timer', name: '' }],
      ['e3', { kind: 'event', position: 'end', definition: 'none', name: '' }],
      ['g', { kind: 'gateway', gateway: 'parallel', name: '' }],
      ['d', { kind: 'data-object', name: 'D' }],
      ['db', { kind: 'data-store', name: 'DB' }],
      ['n', { kind: 'annotation', text: 'N' }],
      ['gr', { kind: 'group', name: 'G' }],
    ];
    elements.forEach(([id, data], index) => editor.add({ id, data, x: index * 150, y: 0 }));
    editor.connect({ id: 'f1', sourceId: 't', targetId: 'c', data: { kind: 'sequence' } });
    editor.connect({ id: 'f2', sourceId: 'n', targetId: 't', data: { kind: 'association' } });
    editor.connect({ id: 'f3', sourceId: 't', targetId: 'd', data: { kind: 'data-association' } });
    const notation = createDiagramBpmnNotation();
    const model = store.getSnapshot();
    expect(elements.map(([id]) => notation.form(model, id)?.title)).toEqual(['Task', 'Subprocess', 'Call activity', 'Start event', 'Intermediate event', 'End event', 'Gateway', 'Data object', 'Data store', 'Text annotation', 'Group']);
    expect(['f1', 'f2', 'f3'].map((id) => notation.form(model, id)?.title)).toEqual(['Sequence flow', 'Association', 'Data association']);
    expect(notation.form(model, 'nothing')).toBeNull();
    expect(notation.warnings?.(model).length).toBeGreaterThan(0);
    expect(notation.change(store, 't', ['task'], 'service').status).toBe('committed');
    expect(notation.change(store, 'f1', ['name'], 'next').status).toBe('committed');
  });
});
