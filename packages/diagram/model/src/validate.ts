import { type DiagramDiagnostic, type DiagramDiagnosticCode, type DiagramResult, diagnostic, failure, pointer, success } from './diagnostics';
import { checkJson, isPlainObject, type JsonBudget } from './json';
import type { DiagramModel } from './model.types';

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const CONNECTOR_TYPES = ['straight', 'polyline', 'orthogonal', 'bezier'];
const DECORATORS = ['arrow', 'open-arrow', 'diamond', 'open-diamond', 'circle', 'open-circle', 'slash', 'hollow-triangle', 'hollow-diamond', 'crow-foot'];
const CARDINALITIES = ['0..1', '1..1', '0..many', '1..many'];
const SIDES = ['top', 'right', 'bottom', 'left'];
const MIN_LANE_SIZE = 32;

type Fields = Record<string, unknown>;

interface NodeEntry {
  readonly path: string;
  readonly node: Fields;
  readonly ports: Set<string>;
}

/** True when the text is a valid record id: 1–128 of `A–Z a–z 0–9 . _ : -`, starting with a letter or digit. */
export function isDiagramId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

class ModelValidator {
  readonly issues: DiagramDiagnostic[] = [];
  private readonly ids = new Map<string, string>();
  private readonly budget: JsonBudget = { values: 0 };
  private readonly pages = new Set<string>();
  private readonly layers = new Map<string, string>();
  private readonly nodes = new Map<string, NodeEntry>();

  issue(code: DiagramDiagnosticCode, path: string, message: string): void {
    this.issues.push(diagnostic(code, path, message));
  }

  run(model: unknown): void {
    if (!isPlainObject(model)) {
      this.issue('invalid-schema', '', 'A diagram model must be an object.');
      return;
    }
    if (model['schemaVersion'] === undefined) {
      this.issue('invalid-schema', '/schemaVersion', 'The model needs schemaVersion 1.');
    } else if (model['schemaVersion'] !== 1) {
      this.issue('unsupported-version', '/schemaVersion', 'Only schemaVersion 1 is supported.');
    }
    this.allowFields(model, '', ['schemaVersion', 'id', 'data', 'extensions', 'pages', 'layers', 'nodes', 'connectors']);
    this.recordId(model['id'], '/id');
    this.extras(model, '');
    const pages = this.list(model['pages'], '/pages');
    const layers = this.list(model['layers'], '/layers');
    const nodes = this.list(model['nodes'], '/nodes');
    const connectors = this.list(model['connectors'], '/connectors');
    pages.forEach((page, index) => this.page(page, pointer('pages', index)));
    layers.forEach((layer, index) => this.layer(layer, pointer('layers', index)));
    nodes.forEach((node, index) => this.node(node, pointer('nodes', index)));
    for (const entry of this.nodes.values()) {
      this.nodeReferences(entry);
    }
    connectors.forEach((connector, index) => this.connector(connector, pointer('connectors', index)));
  }

  private list(value: unknown, path: string): Fields[] {
    if (!Array.isArray(value)) {
      this.issue('invalid-schema', path, 'The collection must be an array.');
      return [];
    }
    const records: Fields[] = [];
    value.forEach((item, index) => {
      if (isPlainObject(item)) {
        records.push(item);
      } else {
        this.issue('invalid-schema', `${path}/${index}`, 'Every record must be an object.');
      }
    });
    return records;
  }

  private allowFields(record: Fields, path: string, allowed: readonly string[]): void {
    for (const key of Object.keys(record)) {
      if (record[key] !== undefined && !allowed.includes(key)) {
        this.issue('invalid-schema', path + pointer(key), 'The field is not part of the schema.');
      }
    }
  }

  private recordId(value: unknown, path: string): string | undefined {
    if (!isDiagramId(value)) {
      this.issue('invalid-id', path, 'Ids are 1–128 letters, digits, dots, underscores, colons or hyphens, starting with a letter or digit.');
      return undefined;
    }
    const previous = this.ids.get(value);
    if (previous !== undefined) {
      this.issue('duplicate-id', path, `The id is already used at ${previous}.`);
      return undefined;
    }
    this.ids.set(value, path);
    return value;
  }

  private extras(record: Fields, path: string): void {
    for (const key of ['data', 'extensions']) {
      const value = record[key];
      if (value === undefined) {
        continue;
      }
      if (!isPlainObject(value)) {
        this.issue('invalid-json', path + pointer(key), 'The field must be a JSON object.');
      } else {
        checkJson(value, path + pointer(key), this.issues, this.budget);
      }
    }
  }

  private text(value: unknown, path: string, required = true): value is string {
    if (value === undefined && !required) {
      return false;
    }
    if (typeof value !== 'string') {
      this.issue('invalid-value', path, 'The field must be text.');
      return false;
    }
    return true;
  }

  private flag(value: unknown, path: string): void {
    if (value !== undefined && typeof value !== 'boolean') {
      this.issue('invalid-value', path, 'The field must be true or false.');
    }
  }

  private choice(value: unknown, path: string, options: readonly string[], required = false): boolean {
    if (value === undefined && !required) {
      return true;
    }
    if (typeof value !== 'string' || !options.includes(value)) {
      this.issue('invalid-value', path, `The field must be one of: ${options.join(', ')}.`);
      return false;
    }
    return true;
  }

  private number(
    value: unknown,
    path: string,
    rule: { min?: number; max?: number; above?: number; integer?: boolean; required?: boolean; code?: DiagramDiagnosticCode } = {},
  ): value is number {
    if (value === undefined && !rule.required) {
      return false;
    }
    const code = rule.code ?? 'invalid-value';
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      this.issue(code, path, 'The field must be a finite number.');
      return false;
    }
    if (rule.integer && !Number.isInteger(value)) {
      this.issue(code, path, 'The field must be a whole number.');
      return false;
    }
    if ((rule.min !== undefined && value < rule.min) || (rule.max !== undefined && value > rule.max) || (rule.above !== undefined && value <= rule.above)) {
      this.issue(code, path, 'The number is out of the allowed range.');
      return false;
    }
    return true;
  }

  private point(value: unknown, path: string, limit?: number): boolean {
    if (!isPlainObject(value)) {
      this.issue('invalid-geometry', path, 'A point needs finite x and y.');
      return false;
    }
    this.allowFields(value, path, ['x', 'y']);
    const range = limit === undefined ? {} : { min: -limit, max: limit };
    const x = this.number(value['x'], `${path}/x`, { ...range, required: true, code: 'invalid-geometry' });
    const y = this.number(value['y'], `${path}/y`, { ...range, required: true, code: 'invalid-geometry' });
    return x && y;
  }

  private points(value: unknown, path: string, rule: { min: number; max: number; limit?: number }): void {
    if (!Array.isArray(value) || value.length < rule.min || value.length > rule.max) {
      this.issue('invalid-geometry', path, `The list needs ${rule.min}–${rule.max} points.`);
      return;
    }
    value.forEach((point, index) => this.point(point, `${path}/${index}`, rule.limit));
  }

  private page(page: Fields, path: string): void {
    this.allowFields(page, path, ['id', 'name', 'data', 'extensions']);
    const id = this.recordId(page['id'], `${path}/id`);
    this.text(page['name'], `${path}/name`);
    this.extras(page, path);
    if (id) {
      this.pages.add(id);
    }
  }

  private layer(layer: Fields, path: string): void {
    this.allowFields(layer, path, ['id', 'pageId', 'name', 'visible', 'locked', 'data', 'extensions']);
    const id = this.recordId(layer['id'], `${path}/id`);
    this.text(layer['name'], `${path}/name`);
    this.flag(layer['visible'], `${path}/visible`);
    this.flag(layer['locked'], `${path}/locked`);
    this.extras(layer, path);
    const pageId = layer['pageId'];
    if (typeof pageId !== 'string' || !this.pages.has(pageId)) {
      this.issue('invalid-reference', `${path}/pageId`, 'The layer must belong to a page of the model.');
    } else if (id) {
      this.layers.set(id, pageId);
    }
  }

  private ownership(record: Fields, path: string): void {
    const pageId = record['pageId'];
    if (typeof pageId !== 'string' || !this.pages.has(pageId)) {
      this.issue('invalid-reference', `${path}/pageId`, 'The record must belong to a page of the model.');
      return;
    }
    const layerId = record['layerId'];
    if (typeof layerId !== 'string' || this.layers.get(layerId) !== pageId) {
      this.issue('invalid-reference', `${path}/layerId`, 'The record must be on a layer of its page.');
    }
  }

  private node(node: Fields, path: string): void {
    this.allowFields(node, path, [
      'id', 'type', 'pageId', 'layerId', 'parentId', 'bounds', 'rotation', 'ports', 'labels', 'container', 'frame',
      'attachment', 'link', 'compartments', 'pool', 'laneOf', 'phaseId', 'data', 'extensions',
    ]);
    const id = this.recordId(node['id'], `${path}/id`);
    if (typeof node['type'] !== 'string' || node['type'].length === 0 || node['type'].length > 128) {
      this.issue('invalid-value', `${path}/type`, 'The node type must be text of 1–128 characters.');
    }
    this.ownership(node, path);
    this.bounds(node['bounds'], `${path}/bounds`);
    this.number(node['rotation'], `${path}/rotation`, { required: true, code: 'invalid-geometry' });
    this.flag(node['frame'], `${path}/frame`);
    this.extras(node, path);
    const ports = new Set<string>();
    if (!Array.isArray(node['ports'])) {
      this.issue('invalid-schema', `${path}/ports`, 'Ports must be an array.');
    } else {
      node['ports'].forEach((port, index) => {
        const portId = this.port(port, `${path}/ports/${index}`);
        if (portId) {
          ports.add(portId);
        }
      });
    }
    this.labels(node['labels'], `${path}/labels`, 'node');
    if (node['container'] !== undefined) {
      this.container(node['container'], `${path}/container`);
    }
    if (node['compartments'] !== undefined) {
      this.compartments(node['compartments'], `${path}/compartments`, ports);
    }
    if (node['pool'] !== undefined) {
      this.pool(node['pool'], `${path}/pool`);
    }
    if (id) {
      this.nodes.set(id, { path, node, ports });
    }
  }

  private bounds(value: unknown, path: string): void {
    if (!isPlainObject(value)) {
      this.issue('invalid-geometry', path, 'Bounds need finite x, y and a positive width and height.');
      return;
    }
    this.allowFields(value, path, ['x', 'y', 'width', 'height']);
    this.number(value['x'], `${path}/x`, { required: true, code: 'invalid-geometry' });
    this.number(value['y'], `${path}/y`, { required: true, code: 'invalid-geometry' });
    this.number(value['width'], `${path}/width`, { required: true, above: 0, code: 'invalid-geometry' });
    this.number(value['height'], `${path}/height`, { required: true, above: 0, code: 'invalid-geometry' });
  }

  private port(port: unknown, path: string): string | undefined {
    if (!isPlainObject(port)) {
      this.issue('invalid-schema', path, 'A port must be an object.');
      return undefined;
    }
    this.allowFields(port, path, ['id', 'position', 'mode', 'direction', 'connectionType', 'capacity', 'data']);
    const id = this.recordId(port['id'], `${path}/id`);
    this.point(port['position'], `${path}/position`);
    this.choice(port['mode'], `${path}/mode`, ['fixed', 'dynamic']);
    this.choice(port['direction'], `${path}/direction`, ['input', 'output', 'both']);
    this.text(port['connectionType'], `${path}/connectionType`, false);
    this.number(port['capacity'], `${path}/capacity`, { min: 0, integer: true });
    this.extras(port, path);
    return id;
  }

  private labels(value: unknown, path: string, owner: 'node' | 'connector'): void {
    if (!Array.isArray(value)) {
      this.issue('invalid-schema', path, 'Labels must be an array.');
      return;
    }
    value.forEach((label, index) => this.label(label, `${path}/${index}`, owner));
  }

  private label(label: unknown, path: string, owner: 'node' | 'connector'): void {
    if (!isPlainObject(label)) {
      this.issue('invalid-schema', path, 'A label must be an object.');
      return;
    }
    this.allowFields(label, path, ['id', 'text', 'position', 'layout', 'align', 'verticalAlign', 'rotation', 'font', 'stacking', 'path']);
    this.recordId(label['id'], `${path}/id`);
    this.text(label['text'], `${path}/text`);
    this.point(label['position'], `${path}/position`);
    if (label['layout'] !== undefined && (owner === 'connector' || label['layout'] !== 'centered-inside')) {
      this.issue('invalid-value', `${path}/layout`, 'Only node labels can use the centered-inside layout.');
    }
    this.choice(label['align'], `${path}/align`, ['start', 'center', 'end']);
    this.choice(label['verticalAlign'], `${path}/verticalAlign`, ['baseline', 'top', 'middle', 'bottom']);
    this.number(label['rotation'], `${path}/rotation`, { code: 'invalid-geometry' });
    this.choice(label['stacking'], `${path}/stacking`, ['owner', 'layer']);
    if (label['font'] !== undefined) {
      this.font(label['font'], `${path}/font`);
    }
    if (label['path'] !== undefined) {
      if (owner === 'node') {
        this.issue('invalid-value', `${path}/path`, 'Only connector labels can be placed along a path.');
      } else {
        this.labelPath(label['path'], `${path}/path`);
      }
    }
  }

  private font(font: unknown, path: string): void {
    if (!isPlainObject(font)) {
      this.issue('invalid-schema', path, 'A font must be an object.');
      return;
    }
    this.allowFields(font, path, ['family', 'size', 'weight', 'color']);
    this.text(font['family'], `${path}/family`, false);
    this.number(font['size'], `${path}/size`, { above: 0 });
    this.number(font['weight'], `${path}/weight`, { min: 1, max: 1000 });
    if (font['color'] !== undefined && (typeof font['color'] !== 'string' || !COLOR_PATTERN.test(font['color']))) {
      this.issue('invalid-value', `${path}/color`, 'Label colours are opaque #RGB or #RRGGBB.');
    }
  }

  private labelPath(value: unknown, path: string): void {
    if (!isPlainObject(value)) {
      this.issue('invalid-schema', path, 'A label path must be an object.');
      return;
    }
    this.allowFields(value, path, ['fraction', 'offset', 'tangentOffset', 'rotate']);
    this.number(value['fraction'], `${path}/fraction`, { min: 0, max: 1, required: true, code: 'invalid-geometry' });
    this.number(value['offset'], `${path}/offset`, { code: 'invalid-geometry' });
    this.number(value['tangentOffset'], `${path}/tangentOffset`, { code: 'invalid-geometry' });
    this.choice(value['rotate'], `${path}/rotate`, ['none', 'tangent', 'upright']);
  }

  private container(value: unknown, path: string): void {
    if (!isPlainObject(value)) {
      this.issue('invalid-schema', path, 'A container must be an object.');
      return;
    }
    this.allowFields(value, path, ['sizing', 'padding', 'minWidth', 'minHeight', 'clip', 'containment', 'collapsed']);
    this.choice(value['sizing'], `${path}/sizing`, ['fixed', 'children']);
    this.number(value['padding'], `${path}/padding`, { min: 0 });
    this.number(value['minWidth'], `${path}/minWidth`, { min: 0.01 });
    this.number(value['minHeight'], `${path}/minHeight`, { min: 0.01 });
    this.flag(value['clip'], `${path}/clip`);
    this.choice(value['containment'], `${path}/containment`, ['none', 'inside']);
    this.flag(value['collapsed'], `${path}/collapsed`);
  }

  private compartments(value: unknown, path: string, ports: ReadonlySet<string>): void {
    if (!Array.isArray(value)) {
      this.issue('invalid-schema', path, 'Compartments must be an array.');
      return;
    }
    value.forEach((compartment, index) => {
      const at = `${path}/${index}`;
      if (!isPlainObject(compartment)) {
        this.issue('invalid-schema', at, 'A compartment must be an object.');
        return;
      }
      this.allowFields(compartment, at, ['id', 'title', 'subtitle', 'emphasis', 'collapsed', 'rows']);
      this.recordId(compartment['id'], `${at}/id`);
      this.text(compartment['title'], `${at}/title`, false);
      this.text(compartment['subtitle'], `${at}/subtitle`, false);
      this.flag(compartment['emphasis'], `${at}/emphasis`);
      this.flag(compartment['collapsed'], `${at}/collapsed`);
      if (!Array.isArray(compartment['rows'])) {
        this.issue('invalid-schema', `${at}/rows`, 'Rows must be an array.');
        return;
      }
      compartment['rows'].forEach((row, rowIndex) => this.row(row, `${at}/rows/${rowIndex}`, ports));
    });
  }

  private row(row: unknown, path: string, ports: ReadonlySet<string>): void {
    if (!isPlainObject(row)) {
      this.issue('invalid-schema', path, 'A row must be an object.');
      return;
    }
    this.allowFields(row, path, ['id', 'text', 'bold', 'italic', 'underline', 'leftPortId', 'rightPortId']);
    this.recordId(row['id'], `${path}/id`);
    this.text(row['text'], `${path}/text`);
    this.flag(row['bold'], `${path}/bold`);
    this.flag(row['italic'], `${path}/italic`);
    this.flag(row['underline'], `${path}/underline`);
    for (const key of ['leftPortId', 'rightPortId']) {
      const portId = row[key];
      if (portId !== undefined && (typeof portId !== 'string' || !ports.has(portId))) {
        this.issue('invalid-reference', path + pointer(key), 'A row port must be a port of the same node.');
      }
    }
  }

  private pool(value: unknown, path: string): void {
    if (!isPlainObject(value)) {
      this.issue('invalid-schema', path, 'A pool must be an object.');
      return;
    }
    this.allowFields(value, path, ['orientation', 'headerPosition', 'headerSize', 'laneHeaderSize', 'phaseHeaderSize', 'length', 'lanes', 'phases']);
    this.choice(value['orientation'], `${path}/orientation`, ['horizontal', 'vertical'], true);
    this.choice(value['headerPosition'], `${path}/headerPosition`, ['top', 'left']);
    this.number(value['headerSize'], `${path}/headerSize`, { min: 0 });
    this.number(value['laneHeaderSize'], `${path}/laneHeaderSize`, { min: 0 });
    this.number(value['phaseHeaderSize'], `${path}/phaseHeaderSize`, { min: 0 });
    this.number(value['length'], `${path}/length`, { min: MIN_LANE_SIZE });
    if (!Array.isArray(value['lanes']) || value['lanes'].length === 0) {
      this.issue('invalid-schema', `${path}/lanes`, 'A pool needs at least one lane.');
    } else {
      value['lanes'].forEach((lane, index) => this.band(lane, `${path}/lanes/${index}`, 'lane'));
    }
    if (value['phases'] !== undefined) {
      if (!Array.isArray(value['phases'])) {
        this.issue('invalid-schema', `${path}/phases`, 'Phases must be an array.');
      } else {
        value['phases'].forEach((phase, index) => this.band(phase, `${path}/phases/${index}`, 'phase'));
      }
    }
  }

  private band(value: unknown, path: string, kind: 'lane' | 'phase'): void {
    if (!isPlainObject(value)) {
      this.issue('invalid-schema', path, `A ${kind} must be an object.`);
      return;
    }
    this.allowFields(value, path, kind === 'lane' ? ['id', 'name', 'size', 'minSize', 'collapsed'] : ['id', 'name', 'size', 'minSize']);
    if (kind === 'phase') {
      this.recordId(value['id'], `${path}/id`);
    } else if (!isDiagramId(value['id'])) {
      this.issue('invalid-id', `${path}/id`, 'A lane id must be the id of its lane node.');
    }
    this.text(value['name'], `${path}/name`);
    const minimum = this.number(value['minSize'], `${path}/minSize`, { min: MIN_LANE_SIZE }) ? (value['minSize'] as number) : MIN_LANE_SIZE;
    this.number(value['size'], `${path}/size`, { min: minimum, required: true, code: 'invalid-geometry' });
    this.flag(value['collapsed'], `${path}/collapsed`);
  }

  private nodeReferences(entry: NodeEntry): void {
    const { node, path } = entry;
    const parentId = node['parentId'];
    if (parentId !== undefined) {
      const parent = typeof parentId === 'string' ? this.nodes.get(parentId) : undefined;
      if (!parent || parent.node['pageId'] !== node['pageId']) {
        this.issue('invalid-reference', `${path}/parentId`, 'The parent must be a node on the same page.');
      } else if (parent.node['frame'] === true || node['frame'] === true) {
        this.issue('invalid-reference', `${path}/parentId`, 'Frames have no parent and no children.');
      } else if (this.cycles(node)) {
        this.issue('ownership-cycle', `${path}/parentId`, 'The parent chain loops back to the node.');
      }
    }
    if (node['attachment'] !== undefined) {
      this.attachment(node['attachment'], `${path}/attachment`, parentId);
    }
    if (node['link'] !== undefined) {
      this.link(node['link'], `${path}/link`);
    }
    if (node['laneOf'] !== undefined) {
      this.laneOf(node, path);
    }
    if (node['phaseId'] !== undefined) {
      this.phase(node, path);
    }
    const pool = node['pool'];
    if (isPlainObject(pool) && Array.isArray(pool['lanes'])) {
      pool['lanes'].forEach((lane, index) => {
        const laneId = isPlainObject(lane) ? lane['id'] : undefined;
        const laneNode = typeof laneId === 'string' ? this.nodes.get(laneId) : undefined;
        if (laneId !== undefined && (!laneNode || laneNode.node['laneOf'] !== node['id'] || laneNode.node['parentId'] !== node['id'])) {
          this.issue('invalid-reference', `${path}/pool/lanes/${index}/id`, 'Every lane must be a child node of the pool with laneOf set to the pool.');
        }
      });
    }
  }

  private cycles(node: Fields): boolean {
    const seen = new Set<unknown>([node['id']]);
    let current = this.nodes.get(node['parentId'] as string);
    while (current) {
      if (seen.has(current.node['id'])) {
        return true;
      }
      seen.add(current.node['id']);
      const next = current.node['parentId'];
      current = typeof next === 'string' ? this.nodes.get(next) : undefined;
    }
    return false;
  }

  private attachment(value: unknown, path: string, parentId: unknown): void {
    if (!isPlainObject(value)) {
      this.issue('invalid-schema', path, 'An attachment must be an object.');
      return;
    }
    this.allowFields(value, path, ['nodeId', 'side', 'offset']);
    if (value['nodeId'] === undefined || value['nodeId'] !== parentId) {
      this.issue('invalid-reference', `${path}/nodeId`, 'An attached node must be a child of its host.');
    }
    this.choice(value['side'], `${path}/side`, SIDES, true);
    this.number(value['offset'], `${path}/offset`, { min: 0, max: 1, required: true, code: 'invalid-geometry' });
  }

  private link(value: unknown, path: string): void {
    if (!isPlainObject(value)) {
      this.issue('invalid-schema', path, 'A link must be an object.');
      return;
    }
    this.allowFields(value, path, ['pageId', 'nodeId']);
    const pageId = value['pageId'];
    if (typeof pageId !== 'string' || !this.pages.has(pageId)) {
      this.issue('invalid-reference', `${path}/pageId`, 'A link must point to a page of the model.');
      return;
    }
    const nodeId = value['nodeId'];
    if (nodeId !== undefined && (typeof nodeId !== 'string' || this.nodes.get(nodeId)?.node['pageId'] !== pageId)) {
      this.issue('invalid-reference', `${path}/nodeId`, 'A link can point only to a node on the linked page.');
    }
  }

  private laneOf(node: Fields, path: string): void {
    const pool = typeof node['laneOf'] === 'string' ? this.nodes.get(node['laneOf'])?.node['pool'] : undefined;
    const listed = isPlainObject(pool) && Array.isArray(pool['lanes']) && pool['lanes'].some((lane) => isPlainObject(lane) && lane['id'] === node['id']);
    if (!listed || node['parentId'] !== node['laneOf']) {
      this.issue('invalid-reference', `${path}/laneOf`, 'A lane node must be a child of a pool that lists it.');
    }
  }

  private phase(node: Fields, path: string): void {
    const lane = typeof node['parentId'] === 'string' ? this.nodes.get(node['parentId']) : undefined;
    const pool = typeof lane?.node['laneOf'] === 'string' ? this.nodes.get(lane.node['laneOf'])?.node['pool'] : undefined;
    const phases = isPlainObject(pool) && Array.isArray(pool['phases']) ? pool['phases'] : [];
    if (!phases.some((phase) => isPlainObject(phase) && phase['id'] === node['phaseId'])) {
      this.issue('invalid-reference', `${path}/phaseId`, 'A phase can be set only on a lane child, and must be a phase of that pool.');
    }
  }

  private connector(connector: Fields, path: string): void {
    this.allowFields(connector, path, [
      'id', 'type', 'pageId', 'layerId', 'parentId', 'source', 'target', 'waypoints', 'labels', 'controls', 'strokeDash',
      'lineCap', 'cornerRadius', 'sourceDecorator', 'targetDecorator', 'midpointAdornment', 'stacking', 'data', 'extensions',
    ]);
    this.recordId(connector['id'], `${path}/id`);
    this.choice(connector['type'], `${path}/type`, CONNECTOR_TYPES, true);
    this.ownership(connector, path);
    this.extras(connector, path);
    const parentId = connector['parentId'];
    if (parentId !== undefined) {
      const parent = typeof parentId === 'string' ? this.nodes.get(parentId) : undefined;
      if (!parent || parent.node['pageId'] !== connector['pageId'] || parent.node['frame'] === true) {
        this.issue('invalid-reference', `${path}/parentId`, 'The parent must be a node on the same page and not a frame.');
      }
    }
    this.endpoint(connector['source'], `${path}/source`, connector['pageId'], 'output');
    this.endpoint(connector['target'], `${path}/target`, connector['pageId'], 'input');
    const waypoints = connector['waypoints'];
    if (!Array.isArray(waypoints)) {
      this.issue('invalid-schema', `${path}/waypoints`, 'Waypoints must be an array.');
    } else {
      waypoints.forEach((point, index) => this.point(point, `${path}/waypoints/${index}`));
    }
    this.labels(connector['labels'], `${path}/labels`, 'connector');
    if (connector['controls'] !== undefined) {
      this.controls(connector, path);
    }
    if (connector['strokeDash'] !== undefined) {
      this.dash(connector['strokeDash'], `${path}/strokeDash`);
    }
    this.choice(connector['lineCap'], `${path}/lineCap`, ['butt', 'round', 'square']);
    this.number(connector['cornerRadius'], `${path}/cornerRadius`, { min: 0, max: 200, code: 'invalid-geometry' });
    this.choice(connector['stacking'], `${path}/stacking`, ['owner', 'layer']);
    for (const key of ['sourceDecorator', 'targetDecorator']) {
      if (connector[key] !== undefined) {
        this.decorator(connector[key], path + pointer(key));
      }
    }
    if (connector['midpointAdornment'] !== undefined) {
      this.adornment(connector['midpointAdornment'], `${path}/midpointAdornment`);
    }
  }

  private endpoint(value: unknown, path: string, pageId: unknown, end: 'output' | 'input'): void {
    if (!isPlainObject(value)) {
      this.issue('invalid-schema', path, 'An endpoint must be an object.');
      return;
    }
    if (value['kind'] === 'point') {
      this.allowFields(value, path, ['kind', 'point']);
      this.point(value['point'], `${path}/point`);
      return;
    }
    if (value['kind'] !== 'node') {
      this.issue('invalid-schema', `${path}/kind`, 'An endpoint is a node or a point.');
      return;
    }
    this.allowFields(value, path, ['kind', 'nodeId', 'portId']);
    const target = typeof value['nodeId'] === 'string' ? this.nodes.get(value['nodeId']) : undefined;
    if (!target || target.node['pageId'] !== pageId || target.node['frame'] === true) {
      this.issue('invalid-reference', `${path}/nodeId`, 'An endpoint must be a node on the same page and not a frame.');
      return;
    }
    const portId = value['portId'];
    if (portId === undefined) {
      return;
    }
    if (typeof portId !== 'string' || !target.ports.has(portId)) {
      this.issue('invalid-reference', `${path}/portId`, 'The port must be a port of the endpoint node.');
      return;
    }
    const port = (target.node['ports'] as Fields[]).find((candidate) => candidate['id'] === portId);
    const direction = port?.['direction'];
    if (direction !== undefined && direction !== 'both' && direction !== end) {
      this.issue('invalid-reference', `${path}/portId`, end === 'output' ? 'An input port cannot be a source.' : 'An output port cannot be a target.');
    }
  }

  private controls(connector: Fields, path: string): void {
    const value = connector['controls'];
    if (connector['type'] !== 'bezier' || (Array.isArray(connector['waypoints']) && connector['waypoints'].length > 0)) {
      this.issue('invalid-geometry', `${path}/controls`, 'Explicit controls need a bezier connector without waypoints.');
      return;
    }
    if (!isPlainObject(value)) {
      this.issue('invalid-schema', `${path}/controls`, 'Controls must be an object.');
      return;
    }
    this.allowFields(value, `${path}/controls`, ['control1', 'control2']);
    this.point(value['control1'], `${path}/controls/control1`);
    this.point(value['control2'], `${path}/controls/control2`);
  }

  private dash(value: unknown, path: string): void {
    if (!Array.isArray(value) || value.length < 1 || value.length > 8) {
      this.issue('invalid-value', path, 'A dash pattern has 1–8 lengths.');
      return;
    }
    const valid = value.every((length, index) => this.number(length, `${path}/${index}`, { min: 0, max: 64, required: true }));
    if (valid && !value.some((length) => (length as number) > 0)) {
      this.issue('invalid-value', path, 'A dash pattern needs at least one length above zero.');
    }
  }

  private decorator(value: unknown, path: string): void {
    if (!isPlainObject(value)) {
      this.issue('invalid-schema', path, 'A decorator must be an object.');
      return;
    }
    this.allowFields(value, path, ['kind', 'size', 'cardinality']);
    this.choice(value['kind'], `${path}/kind`, DECORATORS, true);
    this.number(value['size'], `${path}/size`, { min: 0.01, required: true });
    if (value['kind'] === 'crow-foot') {
      this.choice(value['cardinality'], `${path}/cardinality`, CARDINALITIES, true);
    } else if (value['cardinality'] !== undefined) {
      this.issue('invalid-value', `${path}/cardinality`, 'Only crow-foot markers have a cardinality.');
    }
  }

  private adornment(value: unknown, path: string): void {
    if (!isPlainObject(value)) {
      this.issue('invalid-schema', path, 'A midpoint adornment must be an object.');
      return;
    }
    this.allowFields(value, path, ['outline', 'strokes', 'fill', 'align']);
    this.points(value['outline'], `${path}/outline`, { min: 3, max: 32, limit: 256 });
    this.choice(value['fill'], `${path}/fill`, ['surface', 'muted', 'line'], true);
    this.choice(value['align'], `${path}/align`, ['path'], false);
    const strokes = value['strokes'];
    if (strokes === undefined) {
      return;
    }
    if (!Array.isArray(strokes) || strokes.length > 16) {
      this.issue('invalid-geometry', `${path}/strokes`, 'An adornment has up to 16 strokes.');
      return;
    }
    strokes.forEach((stroke, index) => this.points(stroke, `${path}/strokes/${index}`, { min: 2, max: 32, limit: 256 }));
  }
}

/** Checks a complete model: schema, ids, geometry and references. Returns the same model when it is valid. */
export function validateDiagramModel(model: unknown): DiagramResult<DiagramModel> {
  const validator = new ModelValidator();
  validator.run(model);
  if (validator.issues.length > 0) {
    return failure(validator.issues);
  }
  return success(model as DiagramModel);
}
