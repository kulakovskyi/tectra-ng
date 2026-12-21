import { type DiagramDiagnostic, type DiagramResult, diagnostic, failure, success } from './diagnostics';
import { DIAGRAM_MODEL_LIMITS, checkJson, deepFreeze, isPlainObject } from './json';
import type { DiagramJsonValue, DiagramModel } from './model.types';
import { createDiagramModel } from './normalize';
import { validateDiagramModel } from './validate';

const FORMAT_PATTERN = /^[A-Za-z][A-Za-z0-9._-]{0,79}$/;

/** Ceilings of migration profiles. */
export const DIAGRAM_CODEC_LIMITS = Object.freeze({ profiles: 16, steps: 32 });

/** One upgrade step of an application document format. */
export interface DiagramMigrationStep {
  /** Version it reads. */
  readonly from: number;
  /** Version it writes, newer than `from`. */
  readonly to: number;
  /** Pure, synchronous upgrade of a frozen copy of the payload; returns JSON. */
  readonly migrate: (payload: DiagramJsonValue) => DiagramJsonValue;
}

/** An application format wrapped around diagram documents as `{ format, version, payload }`. */
export interface DiagramMigrationProfile {
  /** Format name: a letter, then letters, digits, dots, underscores or hyphens, up to 80. */
  readonly format: string;
  /** Version the steps lead to; its payload is a native diagram document. */
  readonly currentVersion: number;
  /** Upgrade steps. */
  readonly steps: readonly DiagramMigrationStep[];
}

/** A decoded document with the migrations that ran. */
export interface DiagramDecodedModel {
  /** The validated, frozen model. */
  readonly model: DiagramModel;
  /** Steps applied, in order. */
  readonly migrations: readonly { readonly from: number; readonly to: number }[];
}

/** Reads native documents and application envelopes, upgrading older envelope versions. */
export interface DiagramPersistenceCodec {
  /** Decodes JSON text. Never throws; the model is untouched by failures. */
  decode(text: string): DiagramResult<DiagramDecodedModel>;
}

/** Writes a model as native JSON (schema version 1). */
export function serializeDiagramModel(model: DiagramModel): DiagramResult<string> {
  const validation = validateDiagramModel(model);
  if (!validation.ok) {
    return failure(validation.diagnostics);
  }
  const text = JSON.stringify(model);
  if (text.length > DIAGRAM_MODEL_LIMITS.textLength) {
    return failure([diagnostic('resource-limit', '', 'The document is longer than the limit allows.')]);
  }
  return success(text);
}

function parse(text: string): DiagramResult<unknown> {
  if (typeof text !== 'string') {
    return failure([diagnostic('invalid-json', '', 'The document must be text.')]);
  }
  if (text.length > DIAGRAM_MODEL_LIMITS.textLength) {
    return failure([diagnostic('resource-limit', '', 'The document is longer than the limit allows.')]);
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return failure([diagnostic('invalid-json', '', 'The text is not valid JSON.')]);
  }
  const issues: DiagramDiagnostic[] = [];
  return checkJson(value, '', issues, { values: 0 }) ? success(value) : failure(issues);
}

function nativeModel(value: unknown): DiagramResult<DiagramModel> {
  if (!isPlainObject(value)) {
    return failure([diagnostic('invalid-schema', '', 'A diagram document is a JSON object.')]);
  }
  if (value['schemaVersion'] === undefined) {
    return failure([diagnostic('invalid-schema', '/schemaVersion', 'A saved document needs schemaVersion 1.')]);
  }
  return createDiagramModel(value);
}

/** Reads native JSON written by `serializeDiagramModel` (an explicit `schemaVersion` is required). */
export function deserializeDiagramModel(text: string): DiagramResult<DiagramModel> {
  const parsed = parse(text);
  return parsed.ok ? nativeModel(parsed.value) : failure(parsed.diagnostics);
}

function checkProfiles(profiles: readonly DiagramMigrationProfile[]): DiagramDiagnostic[] {
  const issues: DiagramDiagnostic[] = [];
  if (!Array.isArray(profiles) || profiles.length > DIAGRAM_CODEC_LIMITS.profiles) {
    return [diagnostic('invalid-profile', '', `Up to ${DIAGRAM_CODEC_LIMITS.profiles} profiles are allowed.`)];
  }
  const formats = new Set<string>();
  profiles.forEach((profile, index) => {
    const path = `/${index}`;
    if (!profile || typeof profile !== 'object' || typeof profile.format !== 'string' || !FORMAT_PATTERN.test(profile.format)) {
      issues.push(diagnostic('invalid-profile', `${path}/format`, 'The format name is invalid.'));
      return;
    }
    if (formats.has(profile.format)) {
      issues.push(diagnostic('invalid-profile', `${path}/format`, 'The format is registered twice.'));
    }
    formats.add(profile.format);
    if (!Number.isSafeInteger(profile.currentVersion) || profile.currentVersion < 1) {
      issues.push(diagnostic('invalid-profile', `${path}/currentVersion`, 'The current version is a positive whole number.'));
    }
    if (!Array.isArray(profile.steps) || profile.steps.length > DIAGRAM_CODEC_LIMITS.steps) {
      issues.push(diagnostic('invalid-profile', `${path}/steps`, `A profile has up to ${DIAGRAM_CODEC_LIMITS.steps} steps.`));
      return;
    }
    const starts = new Set<number>();
    profile.steps.forEach((step: DiagramMigrationStep, stepIndex: number) => {
      const at = `${path}/steps/${stepIndex}`;
      const valid =
        !!step &&
        typeof step === 'object' &&
        Number.isSafeInteger(step.from) &&
        Number.isSafeInteger(step.to) &&
        step.from >= 1 &&
        step.to > step.from &&
        step.to <= profile.currentVersion &&
        typeof step.migrate === 'function';
      if (!valid) {
        issues.push(diagnostic('invalid-profile', at, 'A step goes forward from one version to a newer one, up to the current version.'));
      } else if (starts.has(step.from)) {
        issues.push(diagnostic('invalid-profile', `${at}/from`, 'Two steps start at the same version.'));
      } else {
        starts.add(step.from);
      }
    });
  });
  return issues;
}

function isEnvelope(value: unknown): value is { format: string; version: number; payload: DiagramJsonValue } {
  return isPlainObject(value) && Object.keys(value).length === 3 && 'format' in value && 'version' in value && 'payload' in value;
}

class Codec implements DiagramPersistenceCodec {
  constructor(private readonly profiles: readonly DiagramMigrationProfile[]) {}

  decode(text: string): DiagramResult<DiagramDecodedModel> {
    const parsed = parse(text);
    if (!parsed.ok) {
      return failure(parsed.diagnostics);
    }
    if (!isEnvelope(parsed.value)) {
      const model = nativeModel(parsed.value);
      return model.ok ? success({ model: model.value, migrations: [] }) : failure(model.diagnostics);
    }
    const envelope = parsed.value;
    const profile = this.profiles.find((candidate) => candidate.format === envelope.format);
    if (!profile) {
      return failure([diagnostic('unknown-format', '/format', 'No profile reads this format.')]);
    }
    if (!Number.isSafeInteger(envelope.version) || envelope.version < 1) {
      return failure([diagnostic('invalid-schema', '/version', 'The envelope version is a positive whole number.')]);
    }
    if (envelope.version > profile.currentVersion) {
      return failure([diagnostic('future-version', '/version', 'The document was written by a newer version of the application.')]);
    }
    let payload = envelope.payload;
    let version = envelope.version;
    const migrations: { from: number; to: number }[] = [];
    while (version < profile.currentVersion) {
      const step = profile.steps.find((candidate) => candidate.from === version);
      if (!step) {
        return failure([diagnostic('migration-gap', '/version', 'No migration step starts at this version.')]);
      }
      try {
        payload = step.migrate(deepFreeze(JSON.parse(JSON.stringify(payload)) as DiagramJsonValue));
      } catch {
        return failure([diagnostic('migration-failed', '/payload', 'A migration step failed.')]);
      }
      const issues: DiagramDiagnostic[] = [];
      if (!checkJson(payload, '/payload', issues, { values: 0 })) {
        return failure([diagnostic('migration-failed', '/payload', 'A migration step returned a value that is not JSON.'), ...issues]);
      }
      migrations.push({ from: step.from, to: step.to });
      version = step.to;
    }
    const model = nativeModel(payload);
    return model.ok ? success({ model: model.value, migrations }) : failure(model.diagnostics);
  }
}

/** Creates a codec for native documents and the given application formats; invalid profiles are reported. */
export function createDiagramPersistenceCodec(profiles: readonly DiagramMigrationProfile[] = []): DiagramResult<DiagramPersistenceCodec> {
  const issues = checkProfiles(profiles);
  return issues.length > 0 ? failure(issues) : success(new Codec(profiles));
}
