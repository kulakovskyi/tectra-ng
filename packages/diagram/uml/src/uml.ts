import {
  type DiagramCommand,
  type DiagramCompartment,
  type DiagramConnector,
  type DiagramDecorator,
  type DiagramJsonObject,
  type DiagramModel,
  type DiagramNode,
  type DiagramNotationIssue,
  type DiagramNotationModule,
  type DiagramStore,
  diagramCompartmentLayout,
  diagramNotationData,
  isDiagramId,
  withDiagramNotation,
} from '@tectra-ng/diagram/model';
import { type DiagramNotationDefinition, type DiagramNotationEditResult, type DiagramNotationField, type DiagramNotationForm, commitDiagramNotationEdit, freeDiagramNotationId, rejectDiagramNotationEdit } from '@tectra-ng/diagram/notation';

/** Module id of the UML class notation. */
export const DIAGRAM_UML_MODULE = 'uml-class';
/** Node type of classifiers. */
export const DIAGRAM_UML_CLASSIFIER = 'uml-classifier';

/** Visibility of a member. */
export type DiagramUmlVisibility = 'public' | 'private' | 'protected' | 'package';

/** An attribute of a classifier. */
export interface DiagramUmlAttribute {
  /** Id unique in the classifier. */
  readonly id: string;
  /** Name. */
  readonly name: string;
  /** Type as text. */
  readonly type?: string;
  /** Visibility. */
  readonly visibility?: DiagramUmlVisibility;
  /** Belongs to the classifier, not to instances; drawn underlined. */
  readonly static?: boolean;
  /** Default value as text. */
  readonly defaultValue?: string;
}

/** An operation of a classifier. */
export interface DiagramUmlOperation {
  /** Id unique in the classifier. */
  readonly id: string;
  /** Name. */
  readonly name: string;
  /** Parameters as text, for example `id: string, force: boolean`. */
  readonly parameters?: string;
  /** Return type. */
  readonly returnType?: string;
  /** Visibility. */
  readonly visibility?: DiagramUmlVisibility;
  /** Drawn underlined. */
  readonly static?: boolean;
  /** Drawn in italics. */
  readonly abstract?: boolean;
}

/** Data of a classifier. */
export interface DiagramUmlClassifier {
  /** Kind. */
  readonly kind: 'classifier';
  /** `class`, `abstract`, `interface` or `enum`. */
  readonly classifier: 'class' | 'abstract' | 'interface' | 'enum';
  /** Name. */
  readonly name: string;
  /** Extra stereotype, without guillemets. */
  readonly stereotype?: string;
  /** Attributes. */
  readonly attributes: readonly DiagramUmlAttribute[];
  /** Operations. */
  readonly operations: readonly DiagramUmlOperation[];
  /** Literals of an enumeration. */
  readonly literals?: readonly { readonly id: string; readonly name: string }[];
}

/** Kind of a relationship. */
export type DiagramUmlRelation = 'association' | 'aggregation' | 'composition' | 'generalization' | 'realization' | 'dependency';

/** Data of a relationship. */
export interface DiagramUmlRelationship {
  /** Kind. */
  readonly kind: 'relationship';
  /** The relationship. */
  readonly relation: DiagramUmlRelation;
  /** Name. */
  readonly name?: string;
  /** Multiplicity at the source: `1`, `0..1`, `*`, `1..*`, `2..5`. */
  readonly sourceMultiplicity?: string;
  /** Multiplicity at the target. */
  readonly targetMultiplicity?: string;
  /** An association that can be navigated towards the target. */
  readonly navigable?: boolean;
}

const VISIBILITY = { public: '+', private: '-', protected: '#', package: '~' } as const;
const RELATIONS: readonly DiagramUmlRelation[] = ['association', 'aggregation', 'composition', 'generalization', 'realization', 'dependency'];
const CLASSIFIERS = ['class', 'abstract', 'interface', 'enum'] as const;
const MULTIPLICITY = /^(\*|\d+)(\.\.(\*|\d+))?$/;
const WIDTH = 240;

/** The classifier data of a node, or `null`. */
export function readDiagramUmlClassifier(node: Pick<DiagramNode, 'extensions'>): DiagramUmlClassifier | null {
  const data = diagramNotationData(node, DIAGRAM_UML_MODULE);
  return data?.['kind'] === 'classifier' ? (data as unknown as DiagramUmlClassifier) : null;
}

/** The relationship data of a connector, or `null`. */
export function readDiagramUmlRelationship(connector: Pick<DiagramConnector, 'extensions'>): DiagramUmlRelationship | null {
  const data = diagramNotationData(connector, DIAGRAM_UML_MODULE);
  return data?.['kind'] === 'relationship' ? (data as unknown as DiagramUmlRelationship) : null;
}

function prefix(visibility: DiagramUmlVisibility | undefined): string {
  return visibility ? `${VISIBILITY[visibility]} ` : '';
}

/** The text of an attribute row: `+ name: Type = default`. */
export function diagramUmlAttributeText(attribute: DiagramUmlAttribute): string {
  return `${prefix(attribute.visibility)}${attribute.name}${attribute.type ? `: ${attribute.type}` : ''}${attribute.defaultValue ? ` = ${attribute.defaultValue}` : ''}`;
}

/** The text of an operation row: `+ name(parameters): Type`. */
export function diagramUmlOperationText(operation: DiagramUmlOperation): string {
  return `${prefix(operation.visibility)}${operation.name}(${operation.parameters ?? ''})${operation.returnType ? `: ${operation.returnType}` : ''}`;
}

function compartments(id: string, data: DiagramUmlClassifier): DiagramCompartment[] {
  const stereotype = data.classifier === 'interface' ? '«interface»' : data.classifier === 'enum' ? '«enumeration»' : data.classifier === 'abstract' ? '{abstract}' : data.stereotype ? `«${data.stereotype}»` : undefined;
  const list: DiagramCompartment[] = [
    {
      id: `${id}.attributes`,
      title: data.name,
      ...(stereotype ? { subtitle: stereotype } : {}),
      emphasis: true,
      rows: data.attributes.map((attribute) => ({ id: `${id}.${attribute.id}`, text: diagramUmlAttributeText(attribute), ...(attribute.static ? { underline: true } : {}) })),
    },
    {
      id: `${id}.operations`,
      rows: data.operations.map((operation) => ({ id: `${id}.${operation.id}`, text: diagramUmlOperationText(operation), ...(operation.static ? { underline: true } : {}), ...(operation.abstract ? { italic: true } : {}) })),
    },
  ];
  if (data.classifier === 'enum') {
    list.push({ id: `${id}.literals`, rows: (data.literals ?? []).map((literal) => ({ id: `${id}.${literal.id}`, text: literal.name })) });
  }
  return list;
}

/** The node of a classifier: a heading with its stereotype, attributes, operations and the literals of an enumeration. */
export function createDiagramUmlClassifier(input: { readonly id: string; readonly pageId: string; readonly layerId: string; readonly x: number; readonly y: number; readonly width?: number; readonly data: DiagramUmlClassifier; readonly extensions?: DiagramJsonObject }): DiagramNode {
  const width = input.width ?? WIDTH;
  const list = compartments(input.id, input.data);
  const height = diagramCompartmentLayout({ compartments: list, bounds: { x: 0, y: 0, width, height: 0 } }).height;
  return {
    id: input.id,
    type: DIAGRAM_UML_CLASSIFIER,
    pageId: input.pageId,
    layerId: input.layerId,
    bounds: { x: input.x, y: input.y, width, height },
    rotation: 0,
    labels: [],
    ports: [],
    compartments: list,
    extensions: withDiagramNotation(input.extensions, DIAGRAM_UML_MODULE, 1, input.data as unknown as DiagramJsonObject),
  };
}

function decorators(data: DiagramUmlRelationship): { source?: DiagramDecorator; target?: DiagramDecorator; dash?: readonly number[] } {
  switch (data.relation) {
    case 'aggregation':
      return { source: { kind: 'hollow-diamond', size: 12 } };
    case 'composition':
      return { source: { kind: 'diamond', size: 12 } };
    case 'generalization':
      return { target: { kind: 'hollow-triangle', size: 12 } };
    case 'realization':
      return { target: { kind: 'hollow-triangle', size: 12 }, dash: [6, 4] };
    case 'dependency':
      return { target: { kind: 'open-arrow', size: 10 }, dash: [6, 4] };
    default:
      return data.navigable ? { target: { kind: 'open-arrow', size: 10 } } : {};
  }
}

/** The connector of a relationship with the markers of its kind and multiplicities near its ends. */
export function createDiagramUmlRelationship(input: { readonly id: string; readonly pageId: string; readonly layerId: string; readonly sourceId: string; readonly targetId: string; readonly data: DiagramUmlRelationship; readonly extensions?: DiagramJsonObject }): DiagramConnector {
  const { data, id } = input;
  const marks = decorators(data);
  return {
    id,
    type: 'orthogonal',
    pageId: input.pageId,
    layerId: input.layerId,
    source: { kind: 'node', nodeId: input.sourceId },
    target: { kind: 'node', nodeId: input.targetId },
    waypoints: [],
    labels: [
      ...(data.name ? [{ id: `${id}.name`, text: data.name, position: { x: 0, y: -10 }, path: { fraction: 0.5 } }] : []),
      ...(data.sourceMultiplicity ? [{ id: `${id}.source`, text: data.sourceMultiplicity, position: { x: 0, y: -10 }, path: { fraction: 0.12 } }] : []),
      ...(data.targetMultiplicity ? [{ id: `${id}.target`, text: data.targetMultiplicity, position: { x: 0, y: -10 }, path: { fraction: 0.88 } }] : []),
    ],
    ...(marks.source ? { sourceDecorator: marks.source } : {}),
    ...(marks.target ? { targetDecorator: marks.target } : {}),
    ...(marks.dash ? { strokeDash: marks.dash } : {}),
    extensions: withDiagramNotation(input.extensions, DIAGRAM_UML_MODULE, 1, data as unknown as DiagramJsonObject),
  };
}

function text(value: unknown, max: number): boolean {
  return typeof value === 'string' && value.length <= max;
}

function members(list: unknown, keys: readonly string[]): boolean {
  if (!Array.isArray(list)) {
    return false;
  }
  const ids = new Set<string>();
  for (const member of list as DiagramJsonObject[]) {
    if (typeof member !== 'object' || member === null || Object.keys(member).some((key) => !keys.includes(key)) || !isDiagramId(member['id']) || ids.has(member['id'] as string) || !text(member['name'], 128)) {
      return false;
    }
    for (const key of ['type', 'defaultValue', 'parameters', 'returnType']) {
      if (member[key] !== undefined && !text(member[key], 256)) {
        return false;
      }
    }
    if (member['visibility'] !== undefined && !(member['visibility'] as string in VISIBILITY)) {
      return false;
    }
    for (const key of ['static', 'abstract']) {
      if (member[key] !== undefined && typeof member[key] !== 'boolean') {
        return false;
      }
    }
    ids.add(member['id'] as string);
  }
  return true;
}

function family(classifier: DiagramUmlClassifier['classifier']): 'class' | 'interface' | 'enum' {
  return classifier === 'abstract' ? 'class' : classifier;
}

/** Rules of the UML class notation: classifiers with valid members, relationships between classifiers, generalization within one family, realization of interfaces. */
export function createDiagramUmlModule(): DiagramNotationModule {
  return {
    id: DIAGRAM_UML_MODULE,
    version: 1,
    validate(model) {
      const issues: DiagramNotationIssue[] = [];
      const classifiers = new Map<string, DiagramUmlClassifier>();
      for (const node of model.nodes) {
        const data = diagramNotationData(node, DIAGRAM_UML_MODULE);
        if (!data) {
          continue;
        }
        const allowed = ['kind', 'classifier', 'name', 'stereotype', 'attributes', 'operations', 'literals'];
        const valid =
          data['kind'] === 'classifier' &&
          node.type === DIAGRAM_UML_CLASSIFIER &&
          Object.keys(data).every((key) => allowed.includes(key)) &&
          (CLASSIFIERS as readonly unknown[]).includes(data['classifier']) &&
          text(data['name'], 128) &&
          (data['stereotype'] === undefined || text(data['stereotype'], 64)) &&
          members(data['attributes'], ['id', 'name', 'type', 'visibility', 'static', 'defaultValue']) &&
          members(data['operations'], ['id', 'name', 'parameters', 'returnType', 'visibility', 'static', 'abstract']) &&
          (data['literals'] === undefined || members(data['literals'], ['id', 'name']));
        if (!valid) {
          issues.push({ id: node.id, message: `${node.id}: a classifier has a kind, a name and valid attributes, operations and literals.` });
          continue;
        }
        classifiers.set(node.id, data as unknown as DiagramUmlClassifier);
      }
      for (const connector of model.connectors) {
        const data = diagramNotationData(connector, DIAGRAM_UML_MODULE);
        if (!data) {
          continue;
        }
        const allowed = ['kind', 'relation', 'name', 'sourceMultiplicity', 'targetMultiplicity', 'navigable'];
        const valid =
          data['kind'] === 'relationship' &&
          Object.keys(data).every((key) => allowed.includes(key)) &&
          (RELATIONS as readonly unknown[]).includes(data['relation']) &&
          (data['name'] === undefined || text(data['name'], 128)) &&
          (data['navigable'] === undefined || typeof data['navigable'] === 'boolean') &&
          ['sourceMultiplicity', 'targetMultiplicity'].every((key) => data[key] === undefined || (typeof data[key] === 'string' && MULTIPLICITY.test(data[key] as string)));
        if (!valid) {
          issues.push({ id: connector.id, message: `${connector.id}: a relationship has a kind and multiplicities like 1, 0..1, * or 1..*.` });
          continue;
        }
        const source = connector.source.kind === 'node' ? classifiers.get(connector.source.nodeId) : undefined;
        const target = connector.target.kind === 'node' ? classifiers.get(connector.target.nodeId) : undefined;
        if (!source || !target) {
          issues.push({ id: connector.id, message: `${connector.id}: both ends of a relationship are classifiers.` });
        } else if (data['relation'] === 'generalization' && (family(source.classifier) !== family(target.classifier) || source.classifier === 'enum')) {
          issues.push({ id: connector.id, message: `${connector.id}: a generalization joins two classes or two interfaces.` });
        } else if (data['relation'] === 'realization' && (source.classifier === 'interface' || target.classifier !== 'interface')) {
          issues.push({ id: connector.id, message: `${connector.id}: a class realizes an interface.` });
        }
      }
      return issues;
    },
    warnings(model) {
      const warnings: DiagramNotationIssue[] = [];
      for (const node of model.nodes) {
        const data = readDiagramUmlClassifier(node);
        if (!data) {
          continue;
        }
        if (!data.name.trim()) {
          warnings.push({ id: node.id, message: 'The classifier has no name.' });
        }
        if (data.classifier === 'interface' && data.attributes.length > 0) {
          warnings.push({ id: node.id, message: 'The interface has attributes.' });
        }
        if (data.classifier === 'enum' && !data.literals?.length) {
          warnings.push({ id: node.id, message: 'The enumeration has no literals.' });
        }
        const names = [...data.attributes, ...data.operations].map((member) => member.name);
        if (new Set(names).size !== names.length) {
          warnings.push({ id: node.id, message: 'Two members have the same name.' });
        }
        if (data.classifier !== 'abstract' && data.classifier !== 'interface' && data.operations.some((operation) => operation.abstract)) {
          warnings.push({ id: node.id, message: 'A concrete class has an abstract operation.' });
        }
      }
      return warnings;
    },
  };
}

type MemberList = 'attributes' | 'operations' | 'literals';

function taken(model: DiagramModel): (id: string) => boolean {
  const ids = new Set<string>([...model.nodes.map((node) => node.id), ...model.connectors.map((connector) => connector.id)]);
  model.nodes.forEach((node) => node.compartments?.forEach((compartment) => [compartment, ...compartment.rows].forEach((entry) => ids.add(entry.id))));
  model.connectors.forEach((connector) => connector.labels.forEach((label) => ids.add(label.id)));
  return (id) => ids.has(id);
}

/** Edits of a UML class diagram; every call is one transaction and one undo step. */
export class DiagramUmlEditor {
  constructor(
    /** The store edits go to. */
    readonly store: DiagramStore,
  ) {}

  private classifier(id: string): { node: DiagramNode; data: DiagramUmlClassifier } | null {
    const node = this.store.getRecord('nodes', id);
    const data = node ? readDiagramUmlClassifier(node) : null;
    return node && data ? { node, data } : null;
  }

  private rewrite(node: DiagramNode, data: DiagramUmlClassifier): DiagramNotationEditResult {
    const next = createDiagramUmlClassifier({ id: node.id, pageId: node.pageId, layerId: node.layerId, x: node.bounds.x, y: node.bounds.y, width: node.bounds.width, data, extensions: node.extensions });
    return commitDiagramNotationEdit(this.store, [{ kind: 'replace', collection: 'nodes', record: { ...node, ...next, parentId: node.parentId } as DiagramNode }]);
  }

  /** Adds a classifier at a world point. */
  addClassifier(input: { readonly name: string; readonly classifier?: DiagramUmlClassifier['classifier']; readonly attributes?: readonly DiagramUmlAttribute[]; readonly operations?: readonly DiagramUmlOperation[]; readonly literals?: readonly { readonly id: string; readonly name: string }[]; readonly stereotype?: string; readonly x: number; readonly y: number; readonly pageId?: string; readonly id?: string }): DiagramNotationEditResult {
    const model = this.store.getSnapshot();
    const pageId = input.pageId ?? model.pages[0].id;
    const layerId = model.layers.find((layer) => layer.pageId === pageId)?.id ?? model.layers[0].id;
    const id = input.id ?? freeDiagramNotationId(taken(model), 'class');
    const data: DiagramUmlClassifier = {
      kind: 'classifier',
      classifier: input.classifier ?? 'class',
      name: input.name,
      ...(input.stereotype ? { stereotype: input.stereotype } : {}),
      attributes: input.attributes ?? [],
      operations: input.operations ?? [],
      ...(input.literals ? { literals: input.literals } : {}),
    };
    return commitDiagramNotationEdit(this.store, [{ kind: 'add', collection: 'nodes', record: createDiagramUmlClassifier({ id, pageId, layerId, x: input.x, y: input.y, data }) }], [id]);
  }

  /** Changes the name, kind or stereotype of a classifier. */
  updateClassifier(id: string, changes: Partial<Pick<DiagramUmlClassifier, 'name' | 'classifier' | 'stereotype'>>): DiagramNotationEditResult {
    const found = this.classifier(id);
    if (!found) {
      return rejectDiagramNotationEdit(`${id} is not a classifier.`);
    }
    const next: Record<string, unknown> = { ...found.data, ...changes };
    if (!next['stereotype']) {
      delete next['stereotype'];
    }
    if (next['classifier'] === 'enum' && !next['literals']) {
      next['literals'] = [];
    }
    return this.rewrite(found.node, next as unknown as DiagramUmlClassifier);
  }

  /** Adds a member to `attributes`, `operations` or `literals`. */
  addMember(id: string, list: MemberList, member: { readonly name: string } & Record<string, unknown>): DiagramNotationEditResult {
    const found = this.classifier(id);
    if (!found) {
      return rejectDiagramNotationEdit(`${id} is not a classifier.`);
    }
    const current = (found.data[list] ?? []) as readonly { id: string }[];
    const prefixes = { attributes: 'attribute', operations: 'operation', literals: 'literal' } as const;
    const memberId = (member['id'] as string | undefined) ?? freeDiagramNotationId((candidate) => [...found.data.attributes, ...found.data.operations, ...(found.data.literals ?? [])].some((existing) => existing.id === candidate), prefixes[list]);
    const result = this.rewrite(found.node, { ...found.data, [list]: [...current, { ...member, id: memberId }] });
    return result.status === 'rejected' ? result : { ...result, createdIds: [memberId] };
  }

  /** Changes a member; empty and `false` values are removed. */
  updateMember(id: string, list: MemberList, memberId: string, changes: Record<string, unknown>): DiagramNotationEditResult {
    const found = this.classifier(id);
    const current = (found?.data[list] ?? []) as readonly Record<string, unknown>[];
    if (!found || !current.some((member) => member['id'] === memberId)) {
      return rejectDiagramNotationEdit(`${memberId} is not a member of ${id}.`);
    }
    const next = current.map((member) => {
      if (member['id'] !== memberId) {
        return member;
      }
      const merged: Record<string, unknown> = { ...member, ...changes };
      for (const key of Object.keys(merged)) {
        if (key !== 'name' && (merged[key] === '' || merged[key] === false || merged[key] === undefined)) {
          delete merged[key];
        }
      }
      return merged;
    });
    return this.rewrite(found.node, { ...found.data, [list]: next });
  }

  /** Removes a member. */
  removeMember(id: string, list: MemberList, memberId: string): DiagramNotationEditResult {
    const found = this.classifier(id);
    const current = (found?.data[list] ?? []) as readonly { id: string }[];
    if (!found || !current.some((member) => member.id === memberId)) {
      return rejectDiagramNotationEdit(`${memberId} is not a member of ${id}.`);
    }
    return this.rewrite(found.node, { ...found.data, [list]: current.filter((member) => member.id !== memberId) });
  }

  /** Moves a member by `offset`. */
  moveMember(id: string, list: MemberList, memberId: string, offset: number): DiagramNotationEditResult {
    const found = this.classifier(id);
    const current = [...((found?.data[list] ?? []) as readonly { id: string }[])];
    const index = current.findIndex((member) => member.id === memberId);
    if (!found || index < 0) {
      return rejectDiagramNotationEdit(`${memberId} is not a member of ${id}.`);
    }
    const target = Math.max(0, Math.min(current.length - 1, index + offset));
    if (target === index) {
      return { status: 'noop' };
    }
    const [moved] = current.splice(index, 1);
    current.splice(target, 0, moved);
    return this.rewrite(found.node, { ...found.data, [list]: current });
  }

  /** Connects two classifiers. */
  connect(input: { readonly sourceId: string; readonly targetId: string; readonly relation: DiagramUmlRelation; readonly data?: Partial<Omit<DiagramUmlRelationship, 'kind' | 'relation'>>; readonly id?: string }): DiagramNotationEditResult {
    const source = this.classifier(input.sourceId);
    if (!source || !this.classifier(input.targetId)) {
      return rejectDiagramNotationEdit('Both ends of a relationship are classifiers.');
    }
    const id = input.id ?? freeDiagramNotationId(taken(this.store.getSnapshot()), `${input.sourceId}-${input.targetId}`);
    const connector = createDiagramUmlRelationship({ id, pageId: source.node.pageId, layerId: source.node.layerId, sourceId: input.sourceId, targetId: input.targetId, data: { kind: 'relationship', relation: input.relation, ...input.data } });
    return commitDiagramNotationEdit(this.store, [{ kind: 'add', collection: 'connectors', record: connector }], [id]);
  }

  /** Changes a relationship. */
  updateRelationship(id: string, changes: Partial<Omit<DiagramUmlRelationship, 'kind'>>): DiagramNotationEditResult {
    const connector = this.store.getRecord('connectors', id);
    const data = connector ? readDiagramUmlRelationship(connector) : null;
    if (!connector || !data || connector.source.kind !== 'node' || connector.target.kind !== 'node') {
      return rejectDiagramNotationEdit(`${id} is not a relationship.`);
    }
    const next: Record<string, unknown> = { ...data, ...changes };
    for (const key of ['name', 'sourceMultiplicity', 'targetMultiplicity', 'navigable']) {
      if (!next[key]) {
        delete next[key];
      }
    }
    const record = createDiagramUmlRelationship({ id, pageId: connector.pageId, layerId: connector.layerId, sourceId: connector.source.nodeId, targetId: connector.target.nodeId, data: next as unknown as DiagramUmlRelationship, extensions: connector.extensions });
    const commands: DiagramCommand[] = [{ kind: 'replace', collection: 'connectors', record: { ...connector, ...record, sourceDecorator: record.sourceDecorator, targetDecorator: record.targetDecorator, strokeDash: record.strokeDash } as DiagramConnector }];
    return commitDiagramNotationEdit(this.store, commands);
  }
}

const VISIBILITY_OPTIONS = [
  { label: 'None', value: '' },
  { label: '+ public', value: 'public' },
  { label: '- private', value: 'private' },
  { label: '# protected', value: 'protected' },
  { label: '~ package', value: 'package' },
];

function memberFields(member: Record<string, unknown>, keys: readonly ('type' | 'parameters' | 'returnType' | 'visibility' | 'static' | 'abstract')[]): DiagramNotationField[] {
  const fields: DiagramNotationField[] = [{ kind: 'text', key: 'name', label: 'Name', value: String(member['name'] ?? '') }];
  for (const key of keys) {
    if (key === 'visibility') {
      fields.push({ kind: 'select', key, label: 'Visibility', value: String(member[key] ?? ''), options: VISIBILITY_OPTIONS });
    } else if (key === 'static' || key === 'abstract') {
      fields.push({ kind: 'toggle', key, label: key === 'static' ? 'Static' : 'Abstract', value: member[key] === true });
    } else {
      fields.push({ kind: 'text', key, label: key === 'type' ? 'Type' : key === 'parameters' ? 'Parameters' : 'Returns', value: String(member[key] ?? '') });
    }
  }
  return fields;
}

/** The UML class notation for `tx-diagram-notation-inspector`. */
export function createDiagramUmlNotation(): DiagramNotationDefinition {
  const module = createDiagramUmlModule();
  const all = module.warnings as (model: DiagramModel) => readonly DiagramNotationIssue[];
  const warningsOf = (model: DiagramModel, id: string) => all(model).filter((issue) => issue.id === id).map((issue) => issue.message);
  return {
    id: DIAGRAM_UML_MODULE,
    module,
    warnings: all,
    form(model, id): DiagramNotationForm | null {
      const node = model.nodes.find((candidate) => candidate.id === id);
      const classifier = node ? readDiagramUmlClassifier(node) : null;
      if (classifier) {
        return {
          title: 'Classifier',
          warnings: warningsOf(model, id),
          fields: [
            { kind: 'text', key: 'name', label: 'Name', value: classifier.name },
            { kind: 'select', key: 'classifier', label: 'Kind', value: classifier.classifier, options: [{ label: 'Class', value: 'class' }, { label: 'Abstract class', value: 'abstract' }, { label: 'Interface', value: 'interface' }, { label: 'Enumeration', value: 'enum' }] },
            { kind: 'text', key: 'stereotype', label: 'Stereotype', value: classifier.stereotype ?? '' },
            { kind: 'list', key: 'attributes', label: 'Attributes', addLabel: 'Add attribute', items: classifier.attributes.map((attribute) => ({ id: attribute.id, label: attribute.name || attribute.id, fields: memberFields(attribute as unknown as Record<string, unknown>, ['type', 'visibility', 'static']) })) },
            { kind: 'list', key: 'operations', label: 'Operations', addLabel: 'Add operation', items: classifier.operations.map((operation) => ({ id: operation.id, label: operation.name || operation.id, fields: memberFields(operation as unknown as Record<string, unknown>, ['parameters', 'returnType', 'visibility', 'static', 'abstract']) })) },
            ...(classifier.classifier === 'enum' ? [{ kind: 'list' as const, key: 'literals', label: 'Literals', addLabel: 'Add literal', items: (classifier.literals ?? []).map((literal) => ({ id: literal.id, label: literal.name || literal.id, fields: memberFields(literal as unknown as Record<string, unknown>, []) })) }] : []),
          ],
        };
      }
      const connector = model.connectors.find((candidate) => candidate.id === id);
      const relationship = connector ? readDiagramUmlRelationship(connector) : null;
      if (!relationship) {
        return null;
      }
      return {
        title: 'Relationship',
        warnings: warningsOf(model, id),
        fields: [
          { kind: 'select', key: 'relation', label: 'Kind', value: relationship.relation, options: RELATIONS.map((relation) => ({ label: relation[0].toUpperCase() + relation.slice(1), value: relation })) },
          { kind: 'text', key: 'name', label: 'Name', value: relationship.name ?? '' },
          { kind: 'text', key: 'sourceMultiplicity', label: 'Source multiplicity', value: relationship.sourceMultiplicity ?? '' },
          { kind: 'text', key: 'targetMultiplicity', label: 'Target multiplicity', value: relationship.targetMultiplicity ?? '' },
          { kind: 'toggle', key: 'navigable', label: 'Navigable', value: relationship.navigable ?? false },
        ],
      };
    },
    change(store, id, path, value) {
      const editor = new DiagramUmlEditor(store);
      if (store.getRecord('connectors', id)) {
        return editor.updateRelationship(id, { [path[0]]: value });
      }
      if (path.length === 1) {
        return editor.updateClassifier(id, { [path[0]]: value });
      }
      return editor.updateMember(id, path[0] as MemberList, path[1], { [path[2]]: value });
    },
    add: (store, id, list) => new DiagramUmlEditor(store).addMember(id, list as MemberList, { name: list === 'operations' ? 'operation' : list === 'literals' ? 'LITERAL' : 'attribute' }),
    remove: (store, id, list, item) => new DiagramUmlEditor(store).removeMember(id, list as MemberList, item),
    move: (store, id, list, item, offset) => new DiagramUmlEditor(store).moveMember(id, list as MemberList, item, offset),
  };
}
