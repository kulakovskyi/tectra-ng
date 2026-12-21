import {
  type DiagramCardinality,
  type DiagramCommand,
  type DiagramConnector,
  type DiagramJsonObject,
  type DiagramModel,
  type DiagramNode,
  type DiagramNotationIssue,
  type DiagramNotationModule,
  type DiagramStore,
  DIAGRAM_COMPARTMENT_LAYOUT,
  diagramNotationData,
  isDiagramId,
  withDiagramNotation,
} from '@tectra-ng/diagram/model';
import { type DiagramNotationDefinition, type DiagramNotationEditResult, type DiagramNotationForm, commitDiagramNotationEdit, freeDiagramNotationId, rejectDiagramNotationEdit } from '@tectra-ng/diagram/notation';

/** Module id of the entity-relationship notation. */
export const DIAGRAM_ER_MODULE = 'er';
/** Node type of entities. */
export const DIAGRAM_ER_ENTITY = 'er-entity';

/** A field of an entity. */
export interface DiagramErField {
  /** Id unique in the entity. */
  readonly id: string;
  /** Column name. */
  readonly name: string;
  /** Data type as text. */
  readonly type?: string;
  /** Key role. */
  readonly key?: 'primary' | 'foreign' | 'unique';
  /** May be empty. */
  readonly nullable?: boolean;
}

/** Data of an entity. */
export interface DiagramErEntity {
  /** Kind. */
  readonly kind: 'entity';
  /** Table or entity name. */
  readonly name: string;
  /** Fields in order. */
  readonly fields: readonly DiagramErField[];
}

/** Data of a relationship. */
export interface DiagramErRelationship {
  /** Kind. */
  readonly kind: 'relationship';
  /** Verb phrase. */
  readonly name?: string;
  /** Identifying relationships are drawn solid, others dashed. */
  readonly identifying: boolean;
  /** Cardinality at the source entity. */
  readonly source: DiagramCardinality;
  /** Cardinality at the target entity. */
  readonly target: DiagramCardinality;
  /** Field of the source entity the relationship starts at. */
  readonly sourceFieldId?: string;
  /** Field of the target entity it ends at. */
  readonly targetFieldId?: string;
}

const CARDINALITIES: readonly DiagramCardinality[] = ['0..1', '1..1', '0..many', '1..many'];
const KEYS = ['primary', 'foreign', 'unique'] as const;
const KEY_PREFIX = { primary: 'PK', foreign: 'FK', unique: 'UQ' } as const;
const WIDTH = 220;

/** The entity data of a node, or `null`. */
export function readDiagramErEntity(node: Pick<DiagramNode, 'extensions'>): DiagramErEntity | null {
  const data = diagramNotationData(node, DIAGRAM_ER_MODULE);
  return data?.['kind'] === 'entity' ? (data as unknown as DiagramErEntity) : null;
}

/** The relationship data of a connector, or `null`. */
export function readDiagramErRelationship(connector: Pick<DiagramConnector, 'extensions'>): DiagramErRelationship | null {
  const data = diagramNotationData(connector, DIAGRAM_ER_MODULE);
  return data?.['kind'] === 'relationship' ? (data as unknown as DiagramErRelationship) : null;
}

function rowId(entity: string, field: string): string {
  return `${entity}.${field}`;
}

/** Port id of a field at one side of an entity. */
export function diagramErFieldPort(entity: string, field: string, side: 'left' | 'right'): string {
  return `${entity}.${field}.${side === 'left' ? 'l' : 'r'}`;
}

/** The node of an entity: a heading and one row per field, with a port at each end of every row. */
export function createDiagramErEntity(input: { readonly id: string; readonly pageId: string; readonly layerId: string; readonly x: number; readonly y: number; readonly width?: number; readonly data: DiagramErEntity; readonly extensions?: DiagramJsonObject }): DiagramNode {
  const { id, data } = input;
  const { title, row, padding } = DIAGRAM_COMPARTMENT_LAYOUT;
  const height = title + (data.fields.length > 0 ? data.fields.length * row + padding * 2 : row / 2);
  return {
    id,
    type: DIAGRAM_ER_ENTITY,
    pageId: input.pageId,
    layerId: input.layerId,
    bounds: { x: input.x, y: input.y, width: input.width ?? WIDTH, height },
    rotation: 0,
    labels: [],
    ports: data.fields.flatMap((field) => [
      { id: diagramErFieldPort(id, field.id, 'left'), position: { x: 0, y: 0 } },
      { id: diagramErFieldPort(id, field.id, 'right'), position: { x: 0, y: 0 } },
    ]),
    compartments: [
      {
        id: `${id}.fields`,
        title: data.name,
        emphasis: true,
        rows: data.fields.map((field) => ({
          id: rowId(id, field.id),
          text: `${field.key ? `${KEY_PREFIX[field.key]}  ` : ''}${field.name}${field.type ? `: ${field.type}` : ''}${field.nullable ? '?' : ''}`,
          ...(field.key === 'primary' ? { bold: true } : {}),
          ...(field.key === 'foreign' ? { italic: true } : {}),
          leftPortId: diagramErFieldPort(id, field.id, 'left'),
          rightPortId: diagramErFieldPort(id, field.id, 'right'),
        })),
      },
    ],
    extensions: withDiagramNotation(input.extensions, DIAGRAM_ER_MODULE, 1, data as unknown as DiagramJsonObject),
  };
}

/** The connector of a relationship: crow's feet with the cardinalities, solid when identifying. */
export function createDiagramErRelationship(input: { readonly id: string; readonly pageId: string; readonly layerId: string; readonly sourceId: string; readonly targetId: string; readonly data: DiagramErRelationship; readonly extensions?: DiagramJsonObject }): DiagramConnector {
  const { data } = input;
  return {
    id: input.id,
    type: 'orthogonal',
    pageId: input.pageId,
    layerId: input.layerId,
    source: { kind: 'node', nodeId: input.sourceId, ...(data.sourceFieldId ? { portId: diagramErFieldPort(input.sourceId, data.sourceFieldId, 'right') } : {}) },
    target: { kind: 'node', nodeId: input.targetId, ...(data.targetFieldId ? { portId: diagramErFieldPort(input.targetId, data.targetFieldId, 'left') } : {}) },
    waypoints: [],
    labels: data.name ? [{ id: `${input.id}.name`, text: data.name, position: { x: 0, y: -10 }, path: { fraction: 0.5 } }] : [],
    sourceDecorator: { kind: 'crow-foot', size: 10, cardinality: data.source },
    targetDecorator: { kind: 'crow-foot', size: 10, cardinality: data.target },
    ...(data.identifying ? {} : { strokeDash: [6, 4] }),
    extensions: withDiagramNotation(input.extensions, DIAGRAM_ER_MODULE, 1, data as unknown as DiagramJsonObject),
  };
}

function text(value: unknown, max: number): boolean {
  return typeof value === 'string' && value.length <= max;
}

function checkEntity(node: DiagramNode, data: DiagramJsonObject, issues: DiagramNotationIssue[]): void {
  const allowed = new Set(['kind', 'name', 'fields']);
  if (Object.keys(data).some((key) => !allowed.has(key)) || !text(data['name'], 128) || !Array.isArray(data['fields'])) {
    issues.push({ id: node.id, message: `${node.id}: an entity has a name of at most 128 characters and a list of fields.` });
    return;
  }
  if (node.type !== DIAGRAM_ER_ENTITY) {
    issues.push({ id: node.id, message: `${node.id}: entity data needs the ${DIAGRAM_ER_ENTITY} node type.` });
  }
  const ids = new Set<string>();
  for (const field of data['fields'] as DiagramJsonObject[]) {
    const fieldKeys = new Set(['id', 'name', 'type', 'key', 'nullable']);
    const valid =
      typeof field === 'object' &&
      field !== null &&
      Object.keys(field).every((key) => fieldKeys.has(key)) &&
      isDiagramId(field['id']) &&
      !ids.has(field['id'] as string) &&
      text(field['name'], 128) &&
      (field['type'] === undefined || text(field['type'], 256)) &&
      (field['key'] === undefined || (KEYS as readonly unknown[]).includes(field['key'])) &&
      (field['nullable'] === undefined || typeof field['nullable'] === 'boolean');
    if (!valid) {
      issues.push({ id: node.id, message: `${node.id}: every field has a unique id, a name, and optionally a type, a key and nullable.` });
      return;
    }
    ids.add(field['id'] as string);
  }
}

function checkRelationship(connector: DiagramConnector, data: DiagramJsonObject, model: DiagramModel, issues: DiagramNotationIssue[]): void {
  const allowed = new Set(['kind', 'name', 'identifying', 'source', 'target', 'sourceFieldId', 'targetFieldId']);
  const valid =
    Object.keys(data).every((key) => allowed.has(key)) &&
    (data['name'] === undefined || text(data['name'], 128)) &&
    typeof data['identifying'] === 'boolean' &&
    (CARDINALITIES as readonly unknown[]).includes(data['source']) &&
    (CARDINALITIES as readonly unknown[]).includes(data['target']);
  if (!valid) {
    issues.push({ id: connector.id, message: `${connector.id}: a relationship has identifying, a source and a target cardinality, and optionally a name.` });
    return;
  }
  for (const end of ['source', 'target'] as const) {
    const endpoint = connector[end];
    const node = endpoint.kind === 'node' ? model.nodes.find((candidate) => candidate.id === endpoint.nodeId) : undefined;
    const entity = node ? readDiagramErEntity(node) : null;
    if (!node || !entity) {
      issues.push({ id: connector.id, message: `${connector.id}: both ends of a relationship are entities.` });
      return;
    }
    const field = data[`${end}FieldId`];
    if (field !== undefined && (!entity.fields.some((candidate) => candidate.id === field) || (endpoint.kind === 'node' && endpoint.portId !== diagramErFieldPort(node.id, field as string, end === 'source' ? 'right' : 'left')))) {
      issues.push({ id: connector.id, message: `${connector.id}: the ${end} field is not a field of its entity.` });
      return;
    }
  }
}

/** Rules of the entity-relationship notation: entities with fields, relationships between entities and their fields. */
export function createDiagramErModule(): DiagramNotationModule {
  return {
    id: DIAGRAM_ER_MODULE,
    version: 1,
    validate(model) {
      const issues: DiagramNotationIssue[] = [];
      for (const node of model.nodes) {
        const data = diagramNotationData(node, DIAGRAM_ER_MODULE);
        if (data) {
          if (data['kind'] === 'entity') {
            checkEntity(node, data, issues);
          } else {
            issues.push({ id: node.id, message: `${node.id}: a node of the ER notation is an entity.` });
          }
        }
      }
      for (const connector of model.connectors) {
        const data = diagramNotationData(connector, DIAGRAM_ER_MODULE);
        if (data) {
          if (data['kind'] === 'relationship') {
            checkRelationship(connector, data, model, issues);
          } else {
            issues.push({ id: connector.id, message: `${connector.id}: a connector of the ER notation is a relationship.` });
          }
        }
      }
      return issues;
    },
    warnings(model) {
      const warnings: DiagramNotationIssue[] = [];
      for (const node of model.nodes) {
        const entity = readDiagramErEntity(node);
        if (!entity) {
          continue;
        }
        if (!entity.name.trim()) {
          warnings.push({ id: node.id, message: 'The entity has no name.' });
        }
        if (entity.fields.length === 0) {
          warnings.push({ id: node.id, message: 'The entity has no fields.' });
        } else if (!entity.fields.some((field) => field.key === 'primary')) {
          warnings.push({ id: node.id, message: 'The entity has no primary key.' });
        }
        for (const field of entity.fields) {
          if (!field.type) {
            warnings.push({ id: node.id, message: `The field ${field.name || field.id} has no type.` });
          }
        }
      }
      for (const connector of model.connectors) {
        const relationship = readDiagramErRelationship(connector);
        if (relationship && (!relationship.sourceFieldId || !relationship.targetFieldId)) {
          warnings.push({ id: connector.id, message: 'The relationship is not bound to fields at both ends.' });
        }
      }
      return warnings;
    },
  };
}

function taken(model: DiagramModel): (id: string) => boolean {
  const ids = new Set<string>([...model.nodes.map((node) => node.id), ...model.connectors.map((connector) => connector.id)]);
  for (const node of model.nodes) {
    node.ports.forEach((port) => ids.add(port.id));
    node.labels.forEach((label) => ids.add(label.id));
    node.compartments?.forEach((compartment) => {
      ids.add(compartment.id);
      compartment.rows.forEach((entry) => ids.add(entry.id));
    });
  }
  return (id) => ids.has(id);
}

/** Edits of an ER diagram; every call is one transaction and one undo step. */
export class DiagramErEditor {
  constructor(
    /** The store edits go to. */
    readonly store: DiagramStore,
  ) {}

  private entity(id: string): { node: DiagramNode; data: DiagramErEntity } | null {
    const node = this.store.getRecord('nodes', id);
    const data = node ? readDiagramErEntity(node) : null;
    return node && data ? { node, data } : null;
  }

  private rewrite(node: DiagramNode, data: DiagramErEntity, extra: DiagramCommand[] = []): DiagramNotationEditResult {
    const next = createDiagramErEntity({ id: node.id, pageId: node.pageId, layerId: node.layerId, x: node.bounds.x, y: node.bounds.y, width: node.bounds.width, data, extensions: node.extensions });
    return commitDiagramNotationEdit(this.store, [{ kind: 'replace', collection: 'nodes', record: { ...node, ...next, parentId: node.parentId } as DiagramNode }, ...extra]);
  }

  /** Adds an entity at a world point of a page. */
  addEntity(input: { readonly name: string; readonly fields?: readonly DiagramErField[]; readonly x: number; readonly y: number; readonly pageId?: string; readonly id?: string }): DiagramNotationEditResult {
    const model = this.store.getSnapshot();
    const pageId = input.pageId ?? model.pages[0].id;
    const layerId = model.layers.find((layer) => layer.pageId === pageId)?.id ?? model.layers[0].id;
    const id = input.id ?? freeDiagramNotationId(taken(model), 'entity');
    const node = createDiagramErEntity({ id, pageId, layerId, x: input.x, y: input.y, data: { kind: 'entity', name: input.name, fields: input.fields ?? [] } });
    return commitDiagramNotationEdit(this.store, [{ kind: 'add', collection: 'nodes', record: node }], [id]);
  }

  /** Renames an entity. */
  renameEntity(id: string, name: string): DiagramNotationEditResult {
    const entity = this.entity(id);
    return entity ? this.rewrite(entity.node, { ...entity.data, name }) : rejectDiagramNotationEdit(`${id} is not an entity.`);
  }

  /** Adds a field at the end, or at `index`. */
  addField(id: string, field: Partial<DiagramErField> & { readonly name: string }, index?: number): DiagramNotationEditResult {
    const entity = this.entity(id);
    if (!entity) {
      return rejectDiagramNotationEdit(`${id} is not an entity.`);
    }
    const fieldId = field.id ?? freeDiagramNotationId((candidate) => entity.data.fields.some((existing) => existing.id === candidate), 'field');
    const fields = [...entity.data.fields];
    fields.splice(index ?? fields.length, 0, { ...field, id: fieldId });
    const result = this.rewrite(entity.node, { ...entity.data, fields });
    return result.status === 'rejected' ? result : { ...result, createdIds: [fieldId] };
  }

  /** Changes a field. */
  updateField(id: string, fieldId: string, changes: Partial<Omit<DiagramErField, 'id'>>): DiagramNotationEditResult {
    const entity = this.entity(id);
    if (!entity || !entity.data.fields.some((field) => field.id === fieldId)) {
      return rejectDiagramNotationEdit(`${fieldId} is not a field of ${id}.`);
    }
    const fields = entity.data.fields.map((field) => {
      if (field.id !== fieldId) {
        return field;
      }
      const next: Record<string, unknown> = { ...field, ...changes };
      for (const key of Object.keys(next)) {
        if (next[key] === undefined || next[key] === '' || next[key] === false) {
          if (key !== 'name') {
            delete next[key];
          }
        }
      }
      return next as unknown as DiagramErField;
    });
    return this.rewrite(entity.node, { ...entity.data, fields });
  }

  /** Removes a field; relationships bound to it move to the entity itself. */
  removeField(id: string, fieldId: string): DiagramNotationEditResult {
    const entity = this.entity(id);
    if (!entity || !entity.data.fields.some((field) => field.id === fieldId)) {
      return rejectDiagramNotationEdit(`${fieldId} is not a field of ${id}.`);
    }
    const commands: DiagramCommand[] = [];
    for (const connector of this.store.getSnapshot().connectors) {
      const data = readDiagramErRelationship(connector);
      if (!data) {
        continue;
      }
      const unbindSource = connector.source.kind === 'node' && connector.source.nodeId === id && data.sourceFieldId === fieldId;
      const unbindTarget = connector.target.kind === 'node' && connector.target.nodeId === id && data.targetFieldId === fieldId;
      if (unbindSource || unbindTarget) {
        const { sourceFieldId, targetFieldId, ...rest } = data;
        const nextData: DiagramErRelationship = { ...rest, ...(unbindSource ? {} : sourceFieldId ? { sourceFieldId } : {}), ...(unbindTarget ? {} : targetFieldId ? { targetFieldId } : {}) };
        commands.push({ kind: 'replace', collection: 'connectors', record: { ...connector, ...createDiagramErRelationship({ id: connector.id, pageId: connector.pageId, layerId: connector.layerId, sourceId: (connector.source as { nodeId: string }).nodeId, targetId: (connector.target as { nodeId: string }).nodeId, data: nextData, extensions: connector.extensions }) } });
      }
    }
    return this.rewrite(entity.node, { ...entity.data, fields: entity.data.fields.filter((field) => field.id !== fieldId) }, commands);
  }

  /** Moves a field by `offset` rows. */
  moveField(id: string, fieldId: string, offset: number): DiagramNotationEditResult {
    const entity = this.entity(id);
    const index = entity?.data.fields.findIndex((field) => field.id === fieldId) ?? -1;
    if (!entity || index < 0) {
      return rejectDiagramNotationEdit(`${fieldId} is not a field of ${id}.`);
    }
    const target = Math.max(0, Math.min(entity.data.fields.length - 1, index + offset));
    if (target === index) {
      return { status: 'noop' };
    }
    const fields = [...entity.data.fields];
    const [moved] = fields.splice(index, 1);
    fields.splice(target, 0, moved);
    return this.rewrite(entity.node, { ...entity.data, fields });
  }

  /** Connects two entities (or two of their fields) with a relationship. */
  connect(input: { readonly sourceId: string; readonly targetId: string; readonly data?: Partial<Omit<DiagramErRelationship, 'kind'>>; readonly id?: string }): DiagramNotationEditResult {
    const source = this.entity(input.sourceId);
    const target = this.entity(input.targetId);
    if (!source || !target) {
      return rejectDiagramNotationEdit('Both ends of a relationship are entities.');
    }
    const id = input.id ?? freeDiagramNotationId(taken(this.store.getSnapshot()), `${input.sourceId}-${input.targetId}`);
    const data: DiagramErRelationship = { kind: 'relationship', identifying: false, source: '1..1', target: '0..many', ...input.data };
    const connector = createDiagramErRelationship({ id, pageId: source.node.pageId, layerId: source.node.layerId, sourceId: input.sourceId, targetId: input.targetId, data });
    return commitDiagramNotationEdit(this.store, [{ kind: 'add', collection: 'connectors', record: connector }], [id]);
  }

  /** Changes a relationship. */
  updateRelationship(id: string, changes: Partial<Omit<DiagramErRelationship, 'kind'>>): DiagramNotationEditResult {
    const connector = this.store.getRecord('connectors', id);
    const data = connector ? readDiagramErRelationship(connector) : null;
    if (!connector || !data || connector.source.kind !== 'node' || connector.target.kind !== 'node') {
      return rejectDiagramNotationEdit(`${id} is not a relationship.`);
    }
    const next: Record<string, unknown> = { ...data, ...changes };
    for (const key of ['name', 'sourceFieldId', 'targetFieldId']) {
      if (!next[key]) {
        delete next[key];
      }
    }
    const record = createDiagramErRelationship({ id, pageId: connector.pageId, layerId: connector.layerId, sourceId: connector.source.nodeId, targetId: connector.target.nodeId, data: next as unknown as DiagramErRelationship, extensions: connector.extensions });
    return commitDiagramNotationEdit(this.store, [{ kind: 'replace', collection: 'connectors', record: { ...connector, ...record } }]);
  }
}

const CARDINALITY_OPTIONS = [
  { label: 'Zero or one', value: '0..1' },
  { label: 'Exactly one', value: '1..1' },
  { label: 'Zero or many', value: '0..many' },
  { label: 'One or many', value: '1..many' },
];

/** The ER notation for `tx-diagram-notation-inspector`: forms of entities and relationships and their edits. */
export function createDiagramErNotation(): DiagramNotationDefinition {
  const module = createDiagramErModule();
  const all = module.warnings as (model: DiagramModel) => readonly DiagramNotationIssue[];
  const warningsOf = (model: DiagramModel, id: string) => all(model).filter((issue) => issue.id === id).map((issue) => issue.message);
  return {
    id: DIAGRAM_ER_MODULE,
    module,
    warnings: all,
    form(model, id): DiagramNotationForm | null {
      const node = model.nodes.find((candidate) => candidate.id === id);
      const entity = node ? readDiagramErEntity(node) : null;
      if (entity) {
        return {
          title: 'Entity',
          warnings: warningsOf(model, id),
          fields: [
            { kind: 'text', key: 'name', label: 'Name', value: entity.name },
            {
              kind: 'list',
              key: 'fields',
              label: 'Fields',
              addLabel: 'Add field',
              items: entity.fields.map((field) => ({
                id: field.id,
                label: field.name || field.id,
                fields: [
                  { kind: 'text', key: 'name', label: 'Name', value: field.name },
                  { kind: 'text', key: 'type', label: 'Type', value: field.type ?? '' },
                  { kind: 'select', key: 'key', label: 'Key', value: field.key ?? 'none', options: [{ label: 'None', value: 'none' }, { label: 'Primary', value: 'primary' }, { label: 'Foreign', value: 'foreign' }, { label: 'Unique', value: 'unique' }] },
                  { kind: 'toggle', key: 'nullable', label: 'Nullable', value: field.nullable ?? false },
                ],
              })),
            },
          ],
        };
      }
      const connector = model.connectors.find((candidate) => candidate.id === id);
      const relationship = connector ? readDiagramErRelationship(connector) : null;
      if (!connector || !relationship) {
        return null;
      }
      const fieldsOf = (end: 'source' | 'target') => {
        const endpoint = connector[end];
        const owner = endpoint.kind === 'node' ? model.nodes.find((candidate) => candidate.id === endpoint.nodeId) : undefined;
        return [{ label: 'The entity', value: '' }, ...((owner && readDiagramErEntity(owner)?.fields) ?? []).map((field) => ({ label: field.name || field.id, value: field.id }))];
      };
      return {
        title: 'Relationship',
        warnings: warningsOf(model, id),
        fields: [
          { kind: 'text', key: 'name', label: 'Name', value: relationship.name ?? '' },
          { kind: 'toggle', key: 'identifying', label: 'Identifying', value: relationship.identifying },
          { kind: 'select', key: 'source', label: 'Source', value: relationship.source, options: CARDINALITY_OPTIONS },
          { kind: 'select', key: 'target', label: 'Target', value: relationship.target, options: CARDINALITY_OPTIONS },
          { kind: 'select', key: 'sourceFieldId', label: 'Source field', value: relationship.sourceFieldId ?? '', options: fieldsOf('source') },
          { kind: 'select', key: 'targetFieldId', label: 'Target field', value: relationship.targetFieldId ?? '', options: fieldsOf('target') },
        ],
      };
    },
    change(store, id, path, value) {
      const editor = new DiagramErEditor(store);
      if (store.getRecord('connectors', id)) {
        return editor.updateRelationship(id, { [path[0]]: value } as Partial<DiagramErRelationship>);
      }
      if (path[0] === 'name') {
        return editor.renameEntity(id, String(value));
      }
      const key = path[2] as keyof DiagramErField;
      return editor.updateField(id, path[1], { [key]: key === 'key' && value === 'none' ? undefined : value } as Partial<DiagramErField>);
    },
    add: (store, id) => new DiagramErEditor(store).addField(id, { name: 'field' }),
    remove: (store, id, _list, item) => new DiagramErEditor(store).removeField(id, item),
    move: (store, id, _list, item, offset) => new DiagramErEditor(store).moveField(id, item, offset),
  };
}
