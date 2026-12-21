import { type DiagramModelInput, type DiagramStore, createDiagramModel, createDiagramStore, withDiagramNotation } from '@tectra-ng/diagram/model';
import { DiagramErEditor, createDiagramErEntity, createDiagramErModule, createDiagramErNotation, createDiagramErRelationship, diagramErFieldPort, readDiagramErEntity, readDiagramErRelationship } from './er';

function store(): DiagramStore {
  const created = createDiagramStore({ nodes: [] }, { notationModules: [createDiagramErModule()] });
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  const editor = new DiagramErEditor(created.value);
  editor.addEntity({ id: 'users', name: 'users', x: 0, y: 0, fields: [{ id: 'id', name: 'id', type: 'uuid', key: 'primary' }] });
  editor.addEntity({ id: 'posts', name: 'posts', x: 300, y: 0, fields: [{ id: 'id', name: 'id', type: 'uuid', key: 'primary' }, { id: 'author', name: 'author_id', type: 'uuid', key: 'foreign' }] });
  editor.connect({ id: 'writes', sourceId: 'users', targetId: 'posts', data: { name: 'writes', sourceFieldId: 'id', targetFieldId: 'author' } });
  return created.value;
}

function issues(model: DiagramModelInput): string[] {
  const created = createDiagramModel(model);
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  return createDiagramErModule().validate(created.value).map((issue) => issue.message);
}

describe('ER records', () => {
  it('builds entities with rows and ports and relationships with crow feet', () => {
    const entity = createDiagramErEntity({ id: 'e', pageId: 'p', layerId: 'l', x: 1, y: 2, data: { kind: 'entity', name: 'e', fields: [{ id: 'a', name: 'a', type: 'int', key: 'primary' }, { id: 'b', name: 'b', key: 'foreign', nullable: true }, { id: 'c', name: 'c', key: 'unique' }] } });
    expect(entity.compartments?.[0].rows.map((row) => row.text)).toEqual(['PK  a: int', 'FK  b?', 'UQ  c']);
    expect(entity.ports.map((port) => port.id)).toContain(diagramErFieldPort('e', 'b', 'right'));
    expect(createDiagramErEntity({ id: 'x', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'entity', name: 'x', fields: [] } }).bounds.height).toBe(40);
    const relationship = createDiagramErRelationship({ id: 'r', pageId: 'p', layerId: 'l', sourceId: 'e', targetId: 'x', data: { kind: 'relationship', identifying: true, source: '0..1', target: '1..many' } });
    expect(relationship.strokeDash).toBeUndefined();
    expect(relationship.labels).toEqual([]);
    expect(relationship.targetDecorator).toEqual({ kind: 'crow-foot', size: 10, cardinality: '1..many' });
    expect(readDiagramErEntity(relationship)).toBeNull();
    expect(readDiagramErRelationship(entity)).toBeNull();
  });
});

describe('ER rules', () => {
  const node = (id: string, data: object, type = 'er-entity') => ({ id, type, bounds: { x: 0, y: 0, width: 10, height: 10 }, extensions: withDiagramNotation(undefined, 'er', 1, data as never) });
  const link = (id: string, data: object, source = 'a', target = 'b', ports: { source?: string; target?: string } = {}) => ({ id, type: 'straight' as const, source: { kind: 'node' as const, nodeId: source, ...(ports.source ? { portId: ports.source } : {}) }, target: { kind: 'node' as const, nodeId: target, ...(ports.target ? { portId: ports.target } : {}) }, extensions: withDiagramNotation(undefined, 'er', 1, data as never) });
  const entity = { kind: 'entity', name: 'a', fields: [{ id: 'f', name: 'f' }] };

  it('reports malformed entities', () => {
    expect(issues({ nodes: [node('a', { ...entity, extra: 1 })] })[0]).toContain('a name of at most');
    expect(issues({ nodes: [node('a', entity, 'rectangle')] })[0]).toContain('node type');
    expect(issues({ nodes: [node('a', { ...entity, fields: [{ id: 'f', name: 'f' }, { id: 'f', name: 'g' }] })] })[0]).toContain('unique id');
    expect(issues({ nodes: [node('a', { ...entity, fields: [{ id: 'f', name: 'f', key: 'other' }] })] })[0]).toContain('unique id');
    expect(issues({ nodes: [node('a', { ...entity, fields: [null] })] })[0]).toContain('unique id');
    expect(issues({ nodes: [node('a', { kind: 'table' })] })[0]).toContain('is an entity');
  });

  it('reports malformed relationships', () => {
    const nodes = [node('a', entity), node('b', entity), { id: 'c', type: 'rectangle', bounds: { x: 0, y: 0, width: 1, height: 1 } }];
    const valid = { kind: 'relationship', identifying: false, source: '1..1', target: '0..many' };
    expect(issues({ nodes, connectors: [link('r', valid)] })).toEqual([]);
    expect(issues({ nodes, connectors: [link('r', { ...valid, source: 'many' })] })[0]).toContain('cardinality');
    expect(issues({ nodes, connectors: [link('r', valid, 'a', 'c')] })[0]).toContain('both ends');
    expect(issues({ nodes, connectors: [link('r', { ...valid, sourceFieldId: 'ghost' })] })[0]).toContain('source field');
    expect(issues({ nodes, connectors: [link('r', { ...valid, sourceFieldId: 'f' })] })[0]).toContain('source field');
    const ported = [nodes[0], { ...node('b', entity), ports: [{ id: 'b.f.l', position: { x: 0, y: 0 } }] }];
    expect(issues({ nodes: ported, connectors: [link('r', { ...valid, targetFieldId: 'f' }, 'a', 'b', { target: 'b.f.l' })] })).toEqual([]);
    expect(issues({ nodes, connectors: [link('r', { kind: 'line' })] })[0]).toContain('is a relationship');
    const loose = { ...link('r', valid), target: { kind: 'point' as const, point: { x: 1, y: 1 } } };
    expect(issues({ nodes, connectors: [loose] })[0]).toContain('both ends');
  });

  it('warns about unfinished entities and relationships', () => {
    const created = createDiagramModel({
      nodes: [node('a', { kind: 'entity', name: ' ', fields: [] }), node('b', { kind: 'entity', name: 'b', fields: [{ id: 'f', name: 'f' }] })],
      connectors: [link('r', { kind: 'relationship', identifying: false, source: '1..1', target: '1..1' })],
    });
    if (!created.ok) {
      throw new Error('model');
    }
    expect(createDiagramErModule().warnings?.(created.value).map((warning) => warning.message)).toEqual(['The entity has no name.', 'The entity has no fields.', 'The entity has no primary key.', 'The field f has no type.', 'The relationship is not bound to fields at both ends.']);
  });
});

describe('ER editor', () => {
  it('edits entities and fields as single undo steps', () => {
    const target = store();
    const editor = new DiagramErEditor(target);
    expect(editor.renameEntity('users', 'people').status).toBe('committed');
    expect(readDiagramErEntity(target.getRecord('nodes', 'users') as never)?.name).toBe('people');
    const added = editor.addField('users', { name: 'email', type: 'text' });
    expect(added.createdIds).toEqual(['field']);
    expect(editor.addField('users', { id: 'nick', name: 'nick' }, 0).status).toBe('committed');
    expect(editor.updateField('users', 'field', { key: 'unique', nullable: true, type: '' }).status).toBe('committed');
    const fields = readDiagramErEntity(target.getRecord('nodes', 'users') as never)?.fields;
    expect(fields?.map((field) => field.id)).toEqual(['nick', 'id', 'field']);
    expect(fields?.[2]).toEqual({ id: 'field', name: 'email', key: 'unique', nullable: true });
    expect(editor.moveField('users', 'nick', 5).status).toBe('committed');
    expect(editor.moveField('users', 'nick', 1).status).toBe('noop');
    expect(editor.moveField('users', 'ghost', 1).status).toBe('rejected');
    expect(editor.addField('ghost', { name: 'x' }).status).toBe('rejected');
    expect(editor.addField('users', { id: 'bad id', name: 'x' }).status).toBe('rejected');
    expect(editor.updateField('users', 'ghost', {}).status).toBe('rejected');
    expect(editor.removeField('users', 'ghost').status).toBe('rejected');
    expect(editor.renameEntity('writes', 'x').status).toBe('rejected');
    target.undo('u1');
    expect(readDiagramErEntity(target.getRecord('nodes', 'users') as never)?.fields[0].id).toBe('nick');
  });

  it('releases relationships bound to a removed field and edits relationships', () => {
    const target = store();
    const editor = new DiagramErEditor(target);
    expect(editor.updateRelationship('writes', { identifying: true, name: '', source: '0..1' }).status).toBe('committed');
    expect(readDiagramErRelationship(target.getRecord('connectors', 'writes') as never)).toEqual({ kind: 'relationship', identifying: true, source: '0..1', target: '0..many', sourceFieldId: 'id', targetFieldId: 'author' });
    expect(editor.removeField('posts', 'author').status).toBe('committed');
    expect(readDiagramErRelationship(target.getRecord('connectors', 'writes') as never)?.targetFieldId).toBeUndefined();
    expect(editor.removeField('users', 'id').status).toBe('committed');
    expect(readDiagramErRelationship(target.getRecord('connectors', 'writes') as never)?.sourceFieldId).toBeUndefined();
    expect(target.getRecord('connectors', 'writes')?.target).toEqual({ kind: 'node', nodeId: 'posts' });
    expect(editor.updateRelationship('users', {}).status).toBe('rejected');
    expect(editor.connect({ sourceId: 'users', targetId: 'ghost' }).status).toBe('rejected');
    expect(editor.connect({ sourceId: 'users', targetId: 'posts' }).createdIds).toEqual(['users-posts']);
    expect(editor.addEntity({ name: 'tags', x: 0, y: 300 }).createdIds).toEqual(['entity']);
  });
});

describe('ER inspector definition', () => {
  it('describes entities and relationships and routes changes', () => {
    const target = store();
    const notation = createDiagramErNotation();
    const model = target.getSnapshot();
    expect(notation.form(model, 'users')?.title).toBe('Entity');
    const relationship = notation.form(model, 'writes');
    expect(relationship?.fields.map((field) => field.key)).toEqual(['name', 'identifying', 'source', 'target', 'sourceFieldId', 'targetFieldId']);
    expect(notation.form(model, 'nothing')).toBeNull();
    expect(notation.warnings?.(model)).toEqual([]);
    expect(notation.change(target, 'users', ['name'], 'members').status).toBe('committed');
    expect(notation.change(target, 'users', ['fields', 'id', 'key'], 'none').status).toBe('committed');
    expect(notation.change(target, 'users', ['fields', 'id', 'nullable'], true).status).toBe('committed');
    expect(notation.change(target, 'writes', ['identifying'], true).status).toBe('committed');
    expect(notation.add?.(target, 'users', 'fields').status).toBe('committed');
    expect(notation.move?.(target, 'users', 'fields', 'field', -1).status).toBe('committed');
    expect(notation.remove?.(target, 'users', 'fields', 'field').status).toBe('committed');
    const unbound = createDiagramStore(
      {
        nodes: [{ id: 'a', type: 'rectangle', bounds: { x: 0, y: 0, width: 1, height: 1 } }],
        connectors: [{ id: 'r', type: 'straight', source: { kind: 'node', nodeId: 'a' }, target: { kind: 'point', point: { x: 9, y: 9 } }, extensions: withDiagramNotation(undefined, 'er', 1, { kind: 'relationship', identifying: false, source: '1..1', target: '1..1' }) }],
      },
    );
    if (!unbound.ok) {
      throw new Error('store');
    }
    expect(notation.form(unbound.value.getSnapshot(), 'r')?.fields[4]).toMatchObject({ options: [{ label: 'The entity', value: '' }] });
    expect(new DiagramErEditor(unbound.value).updateRelationship('r', {}).status).toBe('rejected');
  });
});
