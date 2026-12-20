import { type DiagramDiagnostic, type DiagramResult, diagnostic, failure, pointer, success } from './diagnostics';
import { checkJson, deepFreeze, isPlainObject } from './json';
import type { DiagramModel, DiagramModelInput } from './model.types';
import { validateDiagramModel } from './validate';

type Fields = Record<string, unknown>;

const MODEL_KEYS = ['schemaVersion', 'id', 'pages', 'layers', 'nodes', 'connectors'];

function copyJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(copyJson);
  }
  if (isPlainObject(value)) {
    const copy: Fields = {};
    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) {
        copy[key] = copyJson(item);
      }
    }
    return copy;
  }
  return value;
}

function collectIds(value: unknown, ids: Set<string>): void {
  if (Array.isArray(value)) {
    value.forEach((item) => collectIds(item, ids));
  } else if (isPlainObject(value)) {
    if (typeof value['id'] === 'string') {
      ids.add(value['id']);
    }
    for (const [key, item] of Object.entries(value)) {
      if (key !== 'data' && key !== 'extensions') {
        collectIds(item, ids);
      }
    }
  }
}

function freeId(base: string, used: Set<string>): string {
  let id = base;
  for (let suffix = 2; used.has(id); suffix += 1) {
    id = `${base}-${suffix}`;
  }
  used.add(id);
  return id;
}

function records(value: unknown): Fields[] {
  return Array.isArray(value) ? value.filter(isPlainObject) : [];
}

class Normalizer {
  readonly issues: DiagramDiagnostic[] = [];
  private readonly used = new Set<string>();

  run(input: Fields): Fields {
    collectIds(input, this.used);
    const pages = Array.isArray(input['pages']) ? records(input['pages']) : [{ id: freeId('page', this.used), name: 'Page 1' }];
    const layers: unknown[] = (Array.isArray(input['layers']) ? input['layers'] : []).map((layer) =>
      isPlainObject(layer) && layer['pageId'] === undefined && pages.length === 1 ? { ...layer, pageId: pages[0]['id'] } : layer,
    );
    for (const page of pages) {
      if (!records(layers).some((layer) => layer['pageId'] === page['id'])) {
        layers.push({ id: freeId('layer', this.used), pageId: page['id'], name: 'Layer 1' });
      }
    }
    const nodes = (input['nodes'] as unknown[]).map((node, index) => (isPlainObject(node) ? this.node(node, pointer('nodes', index), pages, records(layers)) : node));
    const connectors = Array.isArray(input['connectors'])
      ? input['connectors'].map((connector, index) => (isPlainObject(connector) ? this.connector(connector, pointer('connectors', index), pages, records(layers), nodes) : connector))
      : (input['connectors'] ?? []);
    const rest = Object.fromEntries(Object.entries(input).filter(([key]) => !MODEL_KEYS.includes(key)));
    return {
      schemaVersion: input['schemaVersion'] ?? 1,
      id: input['id'] ?? 'diagram',
      ...rest,
      pages: Array.isArray(input['pages']) ? input['pages'] : pages,
      layers,
      nodes,
      connectors,
    };
  }

  private place(record: Fields, path: string, pages: Fields[], layers: Fields[], fallback?: Fields): Fields {
    let pageId = record['pageId'];
    let layerId = record['layerId'];
    if (pageId === undefined) {
      pageId =
        pages.length === 1
          ? pages[0]['id']
          : (layers.find((layer) => layer['id'] === layerId)?.['pageId'] ?? fallback?.['pageId']);
      if (pageId === undefined) {
        this.issues.push(diagnostic('invalid-reference', `${path}/pageId`, 'The model has several pages: set pageId.'));
      }
    }
    if (layerId === undefined && pageId !== undefined) {
      const onPage = layers.filter((layer) => layer['pageId'] === pageId);
      layerId = onPage.length === 1 ? onPage[0]['id'] : fallback?.['pageId'] === pageId ? fallback['layerId'] : undefined;
      if (layerId === undefined) {
        this.issues.push(diagnostic('invalid-reference', `${path}/layerId`, 'The page has several layers: set layerId.'));
      }
    }
    return { ...record, pageId, layerId };
  }

  private node(node: Fields, path: string, pages: Fields[], layers: Fields[]): Fields {
    return { ...this.place(node, path, pages, layers), rotation: node['rotation'] ?? 0, ports: node['ports'] ?? [], labels: node['labels'] ?? [] };
  }

  private connector(connector: Fields, path: string, pages: Fields[], layers: Fields[], nodes: unknown): Fields {
    const source = connector['source'];
    const sourceId = isPlainObject(source) ? source['nodeId'] : undefined;
    const sourceNode = Array.isArray(nodes) ? (nodes.find((node) => isPlainObject(node) && node['id'] === sourceId) as Fields | undefined) : undefined;
    return { ...this.place(connector, path, pages, layers, sourceNode), waypoints: connector['waypoints'] ?? [], labels: connector['labels'] ?? [] };
  }
}

/**
 * Builds a complete model from short input: adds the default page and layer, fills page, layer, rotation, ports,
 * labels and waypoints, checks everything and returns a frozen copy. The input is not changed.
 */
export function createDiagramModel(input: DiagramModelInput | DiagramModel | unknown): DiagramResult<DiagramModel> {
  if (!isPlainObject(input)) {
    return failure([diagnostic('invalid-schema', '', 'A diagram must be an object with a nodes array.')]);
  }
  const issues: DiagramDiagnostic[] = [];
  if (!checkJson(input, '', issues, { values: 0 })) {
    return failure(issues);
  }
  if (input['schemaVersion'] !== undefined && input['schemaVersion'] !== 1) {
    return failure([diagnostic('unsupported-version', '/schemaVersion', 'Only schemaVersion 1 is supported.')]);
  }
  if (!Array.isArray(input['nodes'])) {
    return failure([diagnostic('invalid-schema', '/nodes', 'A diagram needs a nodes array.')]);
  }
  const normalizer = new Normalizer();
  const model = normalizer.run(copyJson(input) as Fields);
  if (normalizer.issues.length > 0) {
    return failure(normalizer.issues);
  }
  const result = validateDiagramModel(model);
  return result.ok ? success(deepFreeze(result.value)) : result;
}
