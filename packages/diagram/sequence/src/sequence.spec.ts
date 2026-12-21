import { type DiagramModelInput, type DiagramStore, createDiagramModel, createDiagramStore, validateDiagramSymbol, withDiagramNotation } from '@tectra-ng/diagram/model';
import { DIAGRAM_SEQUENCE_LAYOUT, DiagramSequenceEditor, createDiagramSequenceModule, createDiagramSequenceNotation, layoutDiagramSequence, readDiagramSequenceExecution, readDiagramSequenceFragment, readDiagramSequenceMessage, readDiagramSequencePage, readDiagramSequenceParticipant } from './sequence';

function store(): DiagramStore {
  const created = createDiagramStore({ nodes: [] }, { notationModules: [createDiagramSequenceModule()] });
  if (!created.ok) {
    throw new Error('store');
  }
  const editor = new DiagramSequenceEditor(created.value);
  for (const [id, kind] of [
    ['a', 'actor'],
    ['b', 'boundary'],
    ['c', 'control'],
    ['d', 'database'],
    ['e', 'entity'],
    ['p', 'participant'],
  ] as const) {
    editor.addParticipant(id.toUpperCase(), kind, id);
  }
  editor.addMessage({ id: 'm1', from: 'a', to: 'b', text: 'go' });
  editor.addMessage({ id: 'm2', from: 'b', to: 'b', sort: 'asynchronous', text: 'self' });
  editor.addMessage({ id: 'm3', from: 'b', to: 'e', sort: 'create', text: 'new' });
  editor.addMessage({ id: 'm4', from: 'b', to: 'e', sort: 'delete', text: 'drop' });
  editor.addMessage({ id: 'm5', from: null, to: 'c', sort: 'found', text: 'tick' });
  editor.addMessage({ id: 'm6', from: 'c', to: null, sort: 'lost', text: 'gone' });
  editor.addMessage({ id: 'm7', from: 'b', to: 'a', sort: 'reply', text: '' });
  editor.addExecution('b', 'm1', 'm7', 'busy');
  editor.addFragment({ id: 'f', operator: 'alt', covers: ['b', 'e'], operands: [{ id: 'one', guard: 'x', from: 'm3', to: 'm3' }, { id: 'two', from: 'm4', to: 'm4' }] });
  return created.value;
}

function issues(model: DiagramModelInput): string[] {
  const created = createDiagramModel(model);
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  return createDiagramSequenceModule().validate(created.value).map((issue) => issue.message);
}

const ext = (data: object) => withDiagramNotation(undefined, 'uml-sequence', 1, data as never);
const participant = (id: string) => ({ id, type: 'symbol', bounds: { x: 0, y: 0, width: 10, height: 10 }, extensions: ext({ kind: 'participant', participant: 'participant', name: id }) });
const message = (id: string, data: object = { kind: 'message', sort: 'synchronous', text: 't' }, source: object = { kind: 'node', nodeId: 'a' }, target: object = { kind: 'node', nodeId: 'b' }) => ({ id, type: 'straight' as const, source, target, extensions: ext(data) }) as never;
const page = (order: unknown) => [{ id: 'page', name: 'P', extensions: ext({ kind: 'sequence', order }) }];

describe('sequence layout', () => {
  it('lays rows, lifelines, executions, fragments, creation and deletion out', () => {
    const target = store();
    const model = target.getSnapshot();
    const { top, step, head } = DIAGRAM_SEQUENCE_LAYOUT;
    expect(readDiagramSequencePage(model.pages[0])?.order).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7']);
    const created = target.getRecord('nodes', 'e');
    expect(created?.bounds.y).toBe(top + step * 2 - head / 2);
    expect(target.getRecord('connectors', 'm2')?.waypoints.length).toBe(2);
    expect(target.getRecord('connectors', 'm5')?.source).toEqual({ kind: 'point', point: { x: (target.getRecord('nodes', 'c')?.bounds.x ?? 0) + 60 - 100, y: top + step * 4 } });
    expect(target.getRecord('nodes', 'busy')?.bounds.height).toBe(step * 6 + 12);
    expect(target.getRecord('nodes', 'f')?.frame).toBe(true);
    for (const node of model.nodes) {
      const symbol = node.extensions?.['txEmbeddedSymbol'];
      expect(validateDiagramSymbol(symbol).ok).toBe(true);
    }
    expect(layoutDiagramSequence(model, 'nothing')).toHaveLength(0);
    expect(readDiagramSequenceExecution(model.nodes.find((node) => node.id === 'busy') as never)?.from).toBe('m1');
    expect(readDiagramSequenceFragment(model.nodes.find((node) => node.id === 'f') as never)?.operator).toBe('alt');
    expect(readDiagramSequenceParticipant(model.nodes.find((node) => node.id === 'f') as never)).toBeNull();
    expect(readDiagramSequenceMessage(model.connectors[0])?.text).toBe('go');
  });
});

describe('sequence rules', () => {
  it('rejects malformed records', () => {
    expect(issues({ nodes: [{ ...participant('a'), extensions: ext({ kind: 'participant', participant: 'ghost', name: 'a' }) }] })[0]).toContain('participant has');
    expect(issues({ pages: page(['x', 'x']), nodes: [participant('a')] })[0]).toContain('each message once');
    expect(issues({ pages: [{ id: 'page', name: 'P', extensions: ext({ kind: 'other' }) }], nodes: [participant('a')] })[0]).toContain('each message once');
    expect(issues({ pages: page(['m']), nodes: [participant('a'), participant('b')], connectors: [message('m', { kind: 'message', sort: 'shout', text: 't' })] })[0]).toContain('sort and a text');
    expect(issues({ pages: page([]), nodes: [participant('a'), participant('b')], connectors: [message('m')] })[0]).toContain('missing from the order');
    expect(issues({ pages: page(['m', 'ghost']), nodes: [participant('a'), participant('b')], connectors: [message('m')] })[0]).toContain('not a message');
    expect(issues({ pages: page(['m']), nodes: [participant('a'), participant('b')], connectors: [message('m', { kind: 'message', sort: 'found', text: 't' })] })[0]).toContain('runs between lifelines');
    expect(issues({ pages: page(['m']), nodes: [participant('a'), participant('b')], connectors: [message('m', undefined, { kind: 'point', point: { x: 0, y: 0 } })] })[0]).toContain('runs between lifelines');
  });

  it('checks executions and fragments', () => {
    const base = { pages: page(['m1', 'm2']), connectors: [message('m1'), message('m2')] };
    const execution = (data: object, parentId?: string) => ({ id: 'x', type: 'symbol', ...(parentId ? { parentId } : {}), bounds: { x: 0, y: 0, width: 5, height: 5 }, extensions: ext({ kind: 'execution', ...data }) });
    expect(issues({ ...base, nodes: [participant('a'), participant('b'), execution({ from: 'm1', to: 'm2' }, 'a')] })).toEqual([]);
    expect(issues({ ...base, nodes: [participant('a'), participant('b'), execution({ from: 'm2', to: 'm1' }, 'a')] })[0]).toContain('execution');
    expect(issues({ ...base, nodes: [participant('a'), participant('b'), execution({ from: 'm1', to: 'm2' })] })[0]).toContain('execution');
    const fragment = (data: object) => ({ id: 'f', type: 'symbol', bounds: { x: 0, y: 0, width: 5, height: 5 }, extensions: ext({ kind: 'fragment', operator: 'loop', covers: ['a'], operands: [{ id: 'o', from: 'm1', to: 'm2' }], ...data }) });
    expect(issues({ ...base, nodes: [participant('a'), participant('b'), fragment({})] })).toEqual([]);
    for (const data of [{ operator: 'maybe' }, { covers: [] }, { covers: ['ghost'] }, { operands: [] }, { operands: [{ id: 'o', from: 'm2', to: 'm1' }] }, { operands: [{ id: 'o', from: 'm1', to: 'm2' }, { id: 'p', from: 'm1', to: 'm1' }] }, { operands: [{ id: 'o', from: 'm1', to: 'm1', guard: 5 }] }]) {
      expect(issues({ ...base, nodes: [participant('a'), participant('b'), fragment(data)] })[0]).toContain('fragment has');
    }
  });

  it('warns about unfinished diagrams', () => {
    const created = createDiagramModel({
      pages: page(['m1', 'm2']),
      nodes: [
        { ...participant('a'), extensions: ext({ kind: 'participant', participant: 'actor', name: ' ' }) },
        participant('b'),
        { id: 'f', type: 'symbol', bounds: { x: 0, y: 0, width: 5, height: 5 }, extensions: ext({ kind: 'fragment', operator: 'alt', covers: ['a'], operands: [{ id: 'o', from: 'm1', to: 'm1' }] }) },
      ],
      connectors: [message('m1', { kind: 'message', sort: 'synchronous', text: '' }), message('m2', { kind: 'message', sort: 'reply', text: '' })],
    });
    if (!created.ok) {
      throw new Error('model');
    }
    expect(createDiagramSequenceModule().warnings?.(created.value).map((warning) => warning.message)).toEqual(['The participant has no name.', 'The alt fragment has an operand without a guard.', 'The alt fragment has only one operand.', 'The message has no text.']);
  });
});

describe('sequence editor and inspector', () => {
  it('moves, changes and removes messages and records', () => {
    const target = store();
    const editor = new DiagramSequenceEditor(target);
    expect(editor.moveMessage('m1', 1).status).toBe('committed');
    expect(editor.moveMessage('m1', -5).status).toBe('committed');
    expect(editor.moveMessage('m1', -1).status).toBe('noop');
    expect(editor.moveMessage('ghost', 1).status).toBe('rejected');
    expect(editor.updateMessage('m1', { sort: 'asynchronous', text: 'went' }).status).toBe('committed');
    expect(editor.updateMessage('ghost', {}).status).toBe('rejected');
    expect(editor.update('a', { name: 'Ann' }).status).toBe('committed');
    expect(editor.update('busy', {}).status).toBe('rejected');
    expect(editor.addExecution('ghost', 'm1', 'm2').status).toBe('rejected');
    expect(editor.addMessage({ from: 'a', to: 'p', text: 'later', index: 1 }).createdIds).toEqual(['message']);
    expect(editor.removeMessage('m3').status).toBe('committed');
    expect(readDiagramSequenceFragment(target.getRecord('nodes', 'f') as never)?.operands.map((operand) => operand.id)).toEqual(['two']);
    expect(editor.removeMessage('m4').status).toBe('committed');
    expect(target.getRecord('nodes', 'f')).toBeUndefined();
    expect(editor.removeMessage('m1').status).toBe('committed');
    expect(target.getRecord('nodes', 'busy')).toBeUndefined();
    expect(editor.removeMessage('ghost').status).toBe('rejected');
    expect(editor.addFragment({ operator: 'opt', covers: ['a'], operands: [{ id: 'o', guard: 'g', from: 'm2', to: 'm2' }] }).createdIds).toEqual(['opt']);
  });

  it('describes participants, messages and fragments for the inspector', () => {
    const target = store();
    const notation = createDiagramSequenceNotation();
    const model = target.getSnapshot();
    expect(notation.form(model, 'a')?.title).toBe('Participant');
    expect(notation.form(model, 'f')?.title).toBe('Fragment');
    expect(notation.form(model, 'm1')?.title).toBe('Message');
    expect(notation.form(model, 'busy')).toBeNull();
    expect(notation.warnings?.(model).length).toBeGreaterThan(0);
    expect(notation.change(target, 'a', ['name'], 'Ann').status).toBe('committed');
    expect(notation.change(target, 'm1', ['text'], 'start').status).toBe('committed');
    expect(notation.change(target, 'f', ['operands', 'two', 'guard'], 'else').status).toBe('committed');
    expect(readDiagramSequenceFragment(target.getRecord('nodes', 'f') as never)?.operands[1].guard).toBe('else');
    expect(notation.change(target, 'f', ['operator'], 'par').status).toBe('committed');
  });
});
