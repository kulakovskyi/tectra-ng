/** Code of a model, store or codec diagnostic. */
export type DiagramDiagnosticCode =
  | 'invalid-json'
  | 'resource-limit'
  | 'invalid-schema'
  | 'unsupported-version'
  | 'invalid-id'
  | 'duplicate-id'
  | 'invalid-geometry'
  | 'invalid-value'
  | 'invalid-reference'
  | 'ownership-cycle'
  | 'invalid-command'
  | 'connection-rule'
  | 'stale-revision'
  | 'busy'
  | 'disposed'
  | 'ownership-mode'
  | 'history-unavailable'
  | 'proposal-rejected'
  | 'unknown-format'
  | 'future-version'
  | 'migration-gap'
  | 'migration-failed'
  | 'invalid-profile'
  | 'unavailable-node'
  | 'unavailable-symbol'
  | 'notation-invalid'
  | 'unavailable-extension';

/** A problem found in a model, a command or a document. Messages never repeat the offending value. */
export interface DiagramDiagnostic {
  /** Stable code to branch on. */
  readonly code: DiagramDiagnosticCode;
  /** JSON Pointer to the place of the problem, `''` for the whole input. */
  readonly path: string;
  /** Readable English explanation. */
  readonly message: string;
}

/** Outcome of an operation that can fail: the value, or the diagnostics that stopped it. */
export type DiagramResult<T> =
  | { readonly ok: true; readonly value: T; readonly diagnostics: readonly DiagramDiagnostic[] }
  | { readonly ok: false; readonly diagnostics: readonly DiagramDiagnostic[] };

/** A diagnostic with a code, a JSON Pointer and a message. */
export function diagnostic(code: DiagramDiagnosticCode, path: string, message: string): DiagramDiagnostic {
  return { code, path, message };
}

/** A successful result. */
export function success<T>(value: T, diagnostics: readonly DiagramDiagnostic[] = []): DiagramResult<T> {
  return { ok: true, value, diagnostics };
}

/** A failed result. */
export function failure<T>(diagnostics: readonly DiagramDiagnostic[]): DiagramResult<T> {
  return { ok: false, diagnostics };
}

export function pointer(...parts: (string | number)[]): string {
  return parts.map((part) => `/${String(part).replace(/~/g, '~0').replace(/\//g, '~1')}`).join('');
}
