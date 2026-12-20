import { applyDiagramCommands, changedDiagramIds, type DiagramCommand, invertDiagramPatches } from './commands';
import type { DiagramModel, DiagramNode } from './model.types';
import { createDiagramModel } from './normalize';

function model(): DiagramModel {
  const result = createDiagramModel({
    data: { title: 'Flow' },
    nodes: [
      { id: 'a', type: 'task', bounds: { x: 0, y: 0, width: 10, height: 10 } },
      { id: 'b', type: 'task', bounds: { x: 50, y: 0, width: 10, height: 10 } },
    ],
    connectors: [{ id: 'ab', type: 'straight', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'node', nodeId: 'b' } }],
  });
  if (!result.ok) {
    throw new Error('fixture');
  }
  return result.value;
}

function node(id: string, x = 0): DiagramNode {
  return { id, type: 'task', pageId: 'page', layerId: 'layer', bounds: { x, y: 0, width: 10, height: 10 }, rotation: 0, ports: [], labels: [] };
}

function apply(commands: readonly DiagramCommand[], base = model()) {
  return applyDiagramCommands(base, commands);
}

function issues(commands: readonly DiagramCommand[]): string[] {
  const result = apply(commands);
  return result.ok ? [] : result.diagnostics.map((item) => `${item.code} ${item.path}`);
}

describe('diagram commands', () => {
  it('adds, updates, replaces, reorders and removes records with patches', () => {
    const base = model();
    const result = apply(
      [
        { kind: 'add', collection: 'nodes', record: node('c', 100), index: 0 },
        { kind: 'update', collection: 'nodes', id: 'a', changes: { bounds: { x: 5, y: 5, width: 10, height: 10 } } },
        { kind: 'replace', collection: 'nodes', record: { ...node('b', 70), data: { tag: 'x' } } },
        { kind: 'reorder', collection: 'nodes', ids: ['a', 'b', 'c'] },
        { kind: 'remove', collection: 'connectors', id: 'ab' },
        { kind: 'model-update', changes: { data: { title: 'Next' } } },
      ],
      base,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const next = result.value.model;
    expect(next.nodes.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(next.nodes[0].bounds.x).toBe(5);
    expect(next.nodes[1].data).toEqual({ tag: 'x' });
    expect(next.connectors).toEqual([]);
    expect(next.data).toEqual({ title: 'Next' });
    expect(Object.isFrozen(next.nodes)).toBe(true);
    expect(base.nodes.map((item) => item.id)).toEqual(['a', 'b']);
    expect(result.value.patches.map((patch) => patch.kind)).toEqual(['record', 'record', 'record', 'order', 'record', 'metadata']);
    expect(changedDiagramIds(result.value.patches)).toEqual(new Set(['c', 'a', 'b', 'ab']));

    const undone = applyDiagramCommands(next, invertDiagramPatches(result.value.patches));
    expect(undone.ok && undone.value.model).toEqual(base);
  });

  it('removes a field set to undefined and keeps unchanged records shared', () => {
    const base = model();
    const tagged = apply([{ kind: 'update', collection: 'nodes', id: 'a', changes: { data: { note: 'x' } } }], base);
    const cleared = tagged.ok ? apply([{ kind: 'update', collection: 'nodes', id: 'a', changes: { data: undefined } }], tagged.value.model) : tagged;
    expect(cleared.ok && 'data' in cleared.value.model.nodes[0]).toBe(false);
    expect(cleared.ok && cleared.value.model.nodes[1]).toBe(base.nodes[1]);
    const metadata = apply([{ kind: 'model-update', changes: { data: undefined } }], base);
    expect(metadata.ok && 'data' in metadata.value.model).toBe(false);
  });

  it('returns the same model when nothing changes', () => {
    const base = model();
    const result = apply(
      [
        { kind: 'update', collection: 'nodes', id: 'a', changes: { rotation: 0 } },
        { kind: 'replace', collection: 'nodes', record: base.nodes[1] },
        { kind: 'reorder', collection: 'nodes', ids: ['a', 'b'] },
        { kind: 'model-update', changes: { data: { title: 'Flow' } } },
        { kind: 'replace-model', model: base },
      ],
      base,
    );
    expect(result.ok && result.value.model).toBe(base);
    expect(result.ok && result.value.patches).toEqual([]);
  });

  it('replaces the whole model and reverses it', () => {
    const base = model();
    const result = apply([{ kind: 'replace-model', model: { nodes: [{ id: 'z', type: 'task', bounds: { x: 0, y: 0, width: 1, height: 1 } }] } }], base);
    expect(result.ok && result.value.model.nodes.map((item) => item.id)).toEqual(['z']);
    expect(result.ok && [...changedDiagramIds(result.value.patches)].sort()).toEqual(['a', 'ab', 'b', 'z']);
    const undone = result.ok ? applyDiagramCommands(result.value.model, invertDiagramPatches(result.value.patches)) : result;
    expect(undone.ok && undone.value.model).toEqual(base);
  });

  it('rejects invalid commands without changing anything', () => {
    expect(issues('x' as never)).toEqual(['invalid-command /commands']);
    expect(issues(['x' as never])).toEqual(['invalid-command /commands/0']);
    expect(issues([{ kind: 'paint' } as never])).toEqual(['invalid-command /commands/0/kind']);
    expect(issues([{ kind: 'add', collection: 'edges', record: node('x') } as never])).toEqual(['invalid-command /commands/0/collection']);
    expect(issues([{ kind: 'add', collection: 'nodes', record: 'x' } as never])).toEqual(['invalid-command /commands/0/record']);
    expect(issues([{ kind: 'add', collection: 'nodes', record: node('a') }])).toEqual(['duplicate-id /commands/0/record/id']);
    expect(issues([{ kind: 'add', collection: 'nodes', record: node('c'), index: 5 }])).toEqual(['invalid-command /commands/0/index']);
    expect(issues([{ kind: 'remove', collection: 'nodes', id: 'zz' }])).toEqual(['invalid-reference /commands/0/id']);
    expect(issues([{ kind: 'update', collection: 'nodes', id: 'a', changes: { id: 'q' } as never }])).toEqual(['invalid-command /commands/0/changes']);
    expect(issues([{ kind: 'reorder', collection: 'nodes', ids: ['a'] }])).toEqual(['invalid-command /commands/0/ids']);
    expect(issues([{ kind: 'reorder', collection: 'nodes', ids: ['a', 'a'] }])).toEqual(['invalid-command /commands/0/ids']);
    expect(issues([{ kind: 'model-update', changes: { id: 'x' } as never }])).toEqual(['invalid-command /commands/0/changes']);
    expect(issues([{ kind: 'replace-model', model: { nodes: 'x' } as never }])).toEqual(['invalid-schema /commands/0/model/nodes']);
  });

  it('validates the result and stops at the first failing command', () => {
    expect(issues([{ kind: 'remove', collection: 'nodes', id: 'a' }])).toEqual(['invalid-reference /connectors/0/source/nodeId']);
    expect(
      issues([
        { kind: 'remove', collection: 'nodes', id: 'zz' },
        { kind: 'remove', collection: 'nodes', id: 'yy' },
      ]),
    ).toEqual(['invalid-reference /commands/0/id']);
    expect(issues([{ kind: 'remove', collection: 'connectors', id: 'ab' }, { kind: 'remove', collection: 'nodes', id: 'a' }])).toEqual([]);
  });

  it('inverts order and metadata patches', () => {
    const base = model();
    const result = apply([{ kind: 'reorder', collection: 'nodes', ids: ['b', 'a'] }, { kind: 'model-update', changes: { extensions: { app: 1 } } }], base);
    const inverse = result.ok ? invertDiagramPatches(result.value.patches) : [];
    expect(inverse).toEqual([
      { kind: 'model-update', changes: { data: { title: 'Flow' }, extensions: undefined } },
      { kind: 'reorder', collection: 'nodes', ids: ['a', 'b'] },
    ]);
  });
});
