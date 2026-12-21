import { type DiagramDiagnostic, diagnostic } from './diagnostics';
import type { DiagramConnector, DiagramJsonObject, DiagramJsonValue, DiagramModel, DiagramNode, DiagramPage } from './model.types';

/** Key of the notation envelope in `extensions` of nodes, connectors and pages. */
export const DIAGRAM_NOTATION_KEY = 'txNotation';

/** Domain data of a notation on a record: which module owns it, in which format version. */
export interface DiagramNotationEnvelope {
  /** Module id, for example `er` or `bpmn`. */
  readonly module: string;
  /** Format version of `data`. */
  readonly version: number;
  /** The domain data. */
  readonly data: DiagramJsonObject;
}

/** A problem a notation module found on one record. */
export interface DiagramNotationIssue {
  /** Record id, or `''` for the whole model. */
  readonly id: string;
  /** What is wrong, in English. */
  readonly message: string;
}

/**
 * Rules of a notation, installed in a store with `notationModules`: every change that breaks `validate` is rejected;
 * `warnings` lists what is allowed but unfinished (a task without a name, an entity without a key).
 */
export interface DiagramNotationModule {
  /** Module id. */
  readonly id: string;
  /** Format version it reads and writes. */
  readonly version: number;
  /** Errors of the model for this notation. */
  validate(model: DiagramModel): readonly DiagramNotationIssue[];
  /** Completeness warnings. */
  warnings?(model: DiagramModel): readonly DiagramNotationIssue[];
}

type NotationRecord = Pick<DiagramNode | DiagramConnector | DiagramPage, 'extensions'>;

function isObject(value: DiagramJsonValue | undefined): value is DiagramJsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The notation envelope of a record, or `null`. */
export function diagramNotationEnvelope(record: NotationRecord): DiagramNotationEnvelope | null {
  const value = record.extensions?.[DIAGRAM_NOTATION_KEY];
  if (!isObject(value) || typeof value['module'] !== 'string' || typeof value['version'] !== 'number' || !isObject(value['data'])) {
    return null;
  }
  return { module: value['module'], version: value['version'], data: value['data'] };
}

/** The data of a record when it belongs to a module, or `null`. */
export function diagramNotationData(record: NotationRecord, module: string): DiagramJsonObject | null {
  const envelope = diagramNotationEnvelope(record);
  return envelope && envelope.module === module ? envelope.data : null;
}

/** `extensions` of a record with a notation envelope written into it. */
export function withDiagramNotation(extensions: DiagramJsonObject | undefined, module: string, version: number, data: DiagramJsonObject): DiagramJsonObject {
  return { ...extensions, [DIAGRAM_NOTATION_KEY]: { module, version, data } };
}

/** Checks the notation modules of a store: at most 16, with distinct non-empty ids. */
export function checkDiagramNotationModules(modules: readonly DiagramNotationModule[]): DiagramDiagnostic[] {
  const ids = new Set<string>();
  const problems: DiagramDiagnostic[] = [];
  if (modules.length > 16) {
    problems.push(diagnostic('invalid-value', '/options/notationModules', 'A store takes at most 16 notation modules.'));
  }
  modules.forEach((module, index) => {
    if (!module.id || ids.has(module.id)) {
      problems.push(diagnostic('invalid-value', `/options/notationModules/${index}`, 'Notation modules need distinct, non-empty ids.'));
    }
    ids.add(module.id);
  });
  return problems;
}

/** Errors of a model for its notation modules, envelope versions included. */
export function validateDiagramNotations(model: DiagramModel, modules: readonly DiagramNotationModule[]): DiagramDiagnostic[] {
  if (modules.length === 0) {
    return [];
  }
  const versions = new Map(modules.map((module) => [module.id, module.version]));
  const problems: DiagramDiagnostic[] = [];
  for (const [collection, records] of [
    ['nodes', model.nodes],
    ['connectors', model.connectors],
    ['pages', model.pages],
  ] as const) {
    for (const record of records as readonly (DiagramNode | DiagramConnector | DiagramPage)[]) {
      const envelope = diagramNotationEnvelope(record);
      const version = envelope ? versions.get(envelope.module) : undefined;
      if (envelope && version !== undefined && envelope.version !== version) {
        problems.push(diagnostic('notation-invalid', `/${collection}/${record.id}`, `${record.id} has ${envelope.module} data of version ${envelope.version}; this module reads version ${version}.`));
      }
    }
  }
  for (const module of modules) {
    for (const issue of module.validate(model)) {
      problems.push(diagnostic('notation-invalid', issue.id ? `/${issue.id}` : '', issue.message));
    }
  }
  return problems;
}

/** Completeness warnings of a model for its notation modules. */
export function diagramNotationWarnings(model: DiagramModel, modules: readonly DiagramNotationModule[]): DiagramNotationIssue[] {
  return modules.flatMap((module) => module.warnings?.(model) ?? []);
}
