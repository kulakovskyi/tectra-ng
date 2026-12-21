import { type DiagramModelInput, type DiagramStore, createDiagramModel, createDiagramStore, withDiagramNotation } from '@tectra-ng/diagram/model';
import { DiagramUmlEditor, createDiagramUmlClassifier, createDiagramUmlModule, createDiagramUmlNotation, createDiagramUmlRelationship, diagramUmlAttributeText, diagramUmlOperationText, readDiagramUmlClassifier, readDiagramUmlRelationship } from './uml';

function store(): DiagramStore {
  const created = createDiagramStore({ nodes: [] }, { notationModules: [createDiagramUmlModule()] });
  if (!created.ok) {
    throw new Error('store');
  }
  const editor = new DiagramUmlEditor(created.value);
  editor.addClassifier({ id: 'shape', name: 'Shape', classifier: 'abstract', x: 0, y: 0, operations: [{ id: 'area', name: 'area', returnType: 'number', visibility: 'public', abstract: true }] });
  editor.addClassifier({ id: 'circle', name: 'Circle', x: 0, y: 200, attributes: [{ id: 'r', name: 'radius', type: 'number', visibility: 'private' }] });
  editor.addClassifier({ id: 'drawable', name: 'Drawable', classifier: 'interface', x: 300, y: 0 });
  editor.connect({ id: 'is', sourceId: 'circle', targetId: 'shape', relation: 'generalization' });
  return created.value;
}

function issues(model: DiagramModelInput): string[] {
  const created = createDiagramModel(model);
  if (!created.ok) {
    throw new Error(created.diagnostics[0].message);
  }
  return createDiagramUmlModule().validate(created.value).map((issue) => issue.message);
}

const node = (id: string, data: object, type = 'uml-classifier') => ({ id, type, bounds: { x: 0, y: 0, width: 10, height: 10 }, extensions: withDiagramNotation(undefined, 'uml-class', 1, data as never) });
const link = (id: string, data: object, source = 'a', target = 'b') => ({ id, type: 'straight' as const, source: { kind: 'node' as const, nodeId: source }, target: { kind: 'node' as const, nodeId: target }, extensions: withDiagramNotation(undefined, 'uml-class', 1, data as never) });
const klass = (classifier = 'class') => ({ kind: 'classifier', classifier, name: 'A', attributes: [], operations: [] });

describe('UML records', () => {
  it('writes member rows and relationship markers', () => {
    expect(diagramUmlAttributeText({ id: 'a', name: 'count', type: 'int', visibility: 'protected', defaultValue: '0' })).toBe('# count: int = 0');
    expect(diagramUmlOperationText({ id: 'o', name: 'run', parameters: 'x: int' })).toBe('run(x: int)');
    const enumeration = createDiagramUmlClassifier({ id: 'e', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'classifier', classifier: 'enum', name: 'Color', attributes: [], operations: [{ id: 'o', name: 'next', static: true }], literals: [{ id: 'red', name: 'RED' }] } });
    expect(enumeration.compartments?.map((compartment) => compartment.id)).toEqual(['e.attributes', 'e.operations', 'e.literals']);
    expect(enumeration.compartments?.[0].subtitle).toBe('«enumeration»');
    expect(createDiagramUmlClassifier({ id: 'x', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { ...klass(), stereotype: 'entity', attributes: [{ id: 'a', name: 'a', static: true }] } as never }).compartments?.[0].subtitle).toBe('«entity»');
    expect(createDiagramUmlClassifier({ id: 'y', pageId: 'p', layerId: 'l', x: 0, y: 0, data: { kind: 'classifier', classifier: 'enum', name: 'E', attributes: [], operations: [] } }).compartments?.[2].rows).toEqual([]);
    const kinds = ['association', 'aggregation', 'composition', 'generalization', 'realization', 'dependency'] as const;
    const made = kinds.map((relation) => createDiagramUmlRelationship({ id: relation, pageId: 'p', layerId: 'l', sourceId: 'a', targetId: 'b', data: { kind: 'relationship', relation, sourceMultiplicity: '1', targetMultiplicity: '*', name: 'n' } }));
    expect(made.map((connector) => connector.sourceDecorator?.kind ?? connector.targetDecorator?.kind ?? 'none')).toEqual(['none', 'hollow-diamond', 'diamond', 'hollow-triangle', 'hollow-triangle', 'open-arrow']);
    expect(made[0].labels.map((label) => label.text)).toEqual(['n', '1', '*']);
    expect(createDiagramUmlRelationship({ id: 'x', pageId: 'p', layerId: 'l', sourceId: 'a', targetId: 'b', data: { kind: 'relationship', relation: 'association', navigable: true } }).targetDecorator?.kind).toBe('open-arrow');
    expect(readDiagramUmlClassifier(made[0])).toBeNull();
    expect(readDiagramUmlRelationship(enumeration)).toBeNull();
  });
});

describe('UML rules', () => {
  it('rejects malformed classifiers and members', () => {
    expect(issues({ nodes: [node('a', { ...klass(), extra: 1 })] })[0]).toContain('a classifier has');
    expect(issues({ nodes: [node('a', klass(), 'rectangle')] })[0]).toContain('a classifier has');
    expect(issues({ nodes: [node('a', { ...klass(), attributes: [{ id: 'x', name: 'x', visibility: 'secret' }] })] })[0]).toContain('a classifier has');
    expect(issues({ nodes: [node('a', { ...klass(), attributes: [{ id: 'x', name: 'x', static: 'yes' }] })] })[0]).toContain('a classifier has');
    expect(issues({ nodes: [node('a', { ...klass(), attributes: [{ id: 'x', name: 'x', type: 5 }] })] })[0]).toContain('a classifier has');
    expect(issues({ nodes: [node('a', { ...klass(), attributes: [{ id: 'x', name: 'x' }, { id: 'x', name: 'y' }] })] })[0]).toContain('a classifier has');
    expect(issues({ nodes: [node('a', { ...klass(), attributes: [{ id: 'x', name: 'x', bad: 1 }] })] })[0]).toContain('a classifier has');
    expect(issues({ nodes: [node('a', { ...klass(), attributes: 'none' })] })[0]).toContain('a classifier has');
    expect(issues({ nodes: [node('a', { ...klass(), literals: [{ id: 'l', name: 'L' }] })] })).toEqual([]);
  });

  it('checks relationships between classifiers', () => {
    const nodes = [node('a', klass()), node('b', klass()), node('i', klass('interface')), node('j', klass('interface')), node('e', klass('enum')), { id: 'plain', type: 'rectangle', bounds: { x: 0, y: 0, width: 1, height: 1 } }];
    const relation = (value: string, extra: object = {}) => ({ kind: 'relationship', relation: value, ...extra });
    expect(issues({ nodes, connectors: [link('r', relation('generalization'))] })).toEqual([]);
    expect(issues({ nodes, connectors: [link('r', relation('generalization'), 'a', 'i')] })[0]).toContain('two classes');
    expect(issues({ nodes, connectors: [link('r', relation('generalization'), 'e', 'e')] })[0]).toContain('two classes');
    expect(issues({ nodes, connectors: [link('r', relation('realization'), 'a', 'i')] })).toEqual([]);
    expect(issues({ nodes, connectors: [link('r', relation('realization'), 'i', 'j')] })[0]).toContain('realizes');
    expect(issues({ nodes, connectors: [link('r', relation('association'), 'a', 'plain')] })[0]).toContain('classifiers');
    expect(issues({ nodes, connectors: [link('r', relation('association', { sourceMultiplicity: 'many' }))] })[0]).toContain('multiplicities');
    expect(issues({ nodes, connectors: [link('r', relation('friendship'))] })[0]).toContain('multiplicities');
    expect(issues({ nodes, connectors: [{ ...link('r', relation('association')), target: { kind: 'point' as const, point: { x: 0, y: 0 } } }] })[0]).toContain('classifiers');
  });

  it('warns about unfinished classifiers', () => {
    const created = createDiagramModel({
      nodes: [
        node('a', { ...klass(), name: '', operations: [{ id: 'o', name: 'x', abstract: true }], attributes: [{ id: 'x', name: 'x' }] }),
        node('i', { ...klass('interface'), attributes: [{ id: 'y', name: 'y' }] }),
        node('e', klass('enum')),
      ],
    });
    if (!created.ok) {
      throw new Error('model');
    }
    expect(createDiagramUmlModule().warnings?.(created.value).map((warning) => warning.message)).toEqual(['The classifier has no name.', 'Two members have the same name.', 'A concrete class has an abstract operation.', 'The interface has attributes.', 'The enumeration has no literals.']);
  });
});

describe('UML editor', () => {
  it('edits classifiers, members and relationships', () => {
    const target = store();
    const editor = new DiagramUmlEditor(target);
    expect(editor.updateClassifier('circle', { name: 'Ring', stereotype: '' }).status).toBe('committed');
    expect(editor.updateClassifier('drawable', { classifier: 'enum' }).status).toBe('committed');
    expect(readDiagramUmlClassifier(target.getRecord('nodes', 'drawable') as never)?.literals).toEqual([]);
    expect(editor.addMember('circle', 'operations', { name: 'grow' }).createdIds).toEqual(['operation']);
    expect(editor.addMember('circle', 'attributes', { id: 'c', name: 'center' }).createdIds).toEqual(['c']);
    expect(editor.updateMember('circle', 'attributes', 'r', { visibility: '', static: true }).status).toBe('committed');
    expect(readDiagramUmlClassifier(target.getRecord('nodes', 'circle') as never)?.attributes[0]).toEqual({ id: 'r', name: 'radius', type: 'number', static: true });
    expect(editor.moveMember('circle', 'attributes', 'c', -1).status).toBe('committed');
    expect(editor.moveMember('circle', 'attributes', 'c', -1).status).toBe('noop');
    expect(editor.removeMember('circle', 'attributes', 'c').status).toBe('committed');
    expect(editor.addMember('circle', 'attributes', { id: 'bad id', name: 'x' }).status).toBe('rejected');
    for (const result of [editor.updateClassifier('is', {}), editor.addMember('is', 'attributes', { name: 'x' }), editor.updateMember('circle', 'attributes', 'ghost', {}), editor.removeMember('circle', 'attributes', 'ghost'), editor.moveMember('circle', 'attributes', 'ghost', 1), editor.connect({ sourceId: 'circle', targetId: 'ghost', relation: 'association' }), editor.updateRelationship('circle', {})]) {
      expect(result.status).toBe('rejected');
    }
    expect(editor.connect({ sourceId: 'circle', targetId: 'shape', relation: 'association', data: { navigable: true } }).createdIds).toEqual(['circle-shape']);
    expect(editor.updateRelationship('circle-shape', { relation: 'composition', navigable: false, sourceMultiplicity: '1', targetMultiplicity: '' }).status).toBe('committed');
    expect(target.getRecord('connectors', 'circle-shape')?.sourceDecorator?.kind).toBe('diamond');
    expect(target.getRecord('connectors', 'circle-shape')?.targetDecorator).toBeUndefined();
    expect(editor.updateRelationship('is', { relation: 'realization' }).status).toBe('rejected');
    expect(editor.addClassifier({ name: 'Next', x: 0, y: 400 }).createdIds).toEqual(['class']);
    expect(editor.addClassifier({ name: 'Kind', classifier: 'enum', stereotype: 'flags', literals: [{ id: 'a', name: '' }], x: 0, y: 600 }).status).toBe('committed');
    expect(editor.addMember('circle', 'literals', { name: 'odd' }).status).toBe('committed');
    expect(createDiagramUmlNotation().form(target.getSnapshot(), 'class-2')?.fields.at(-1)).toMatchObject({ key: 'literals', items: [{ label: 'a' }] });
  });

  it('describes and edits records through the notation', () => {
    const target = store();
    const notation = createDiagramUmlNotation();
    expect(notation.form(target.getSnapshot(), 'shape')?.fields.map((field) => field.key)).toEqual(['name', 'classifier', 'stereotype', 'attributes', 'operations']);
    expect(notation.form(target.getSnapshot(), 'is')?.title).toBe('Relationship');
    expect(notation.form(target.getSnapshot(), 'nothing')).toBeNull();
    expect(notation.warnings?.(target.getSnapshot())).toEqual([]);
    expect(notation.change(target, 'shape', ['name'], 'Figure').status).toBe('committed');
    expect(notation.change(target, 'shape', ['operations', 'area', 'static'], true).status).toBe('committed');
    expect(notation.change(target, 'is', ['name'], 'extends').status).toBe('committed');
    expect(notation.change(target, 'drawable', ['classifier'], 'enum').status).toBe('committed');
    expect(notation.form(target.getSnapshot(), 'drawable')?.fields.map((field) => field.key)).toContain('literals');
    for (const list of ['attributes', 'operations', 'literals']) {
      expect(notation.add?.(target, 'drawable', list).status).toBe('committed');
    }
    expect(notation.move?.(target, 'drawable', 'literals', 'literal', 0).status).toBe('noop');
    expect(notation.remove?.(target, 'drawable', 'literals', 'literal').status).toBe('committed');
  });
});
