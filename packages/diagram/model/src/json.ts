import { type DiagramDiagnostic, diagnostic, pointer } from './diagnostics';

/** Ceilings of a diagram document: text length (UTF-16 units), nesting depth and number of JSON values. */
export const DIAGRAM_MODEL_LIMITS = Object.freeze({ textLength: 16_000_000, depth: 64, values: 1_000_000 });

export interface JsonBudget {
  values: number;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function checkJson(value: unknown, path: string, issues: DiagramDiagnostic[], budget: JsonBudget, depth = 0): boolean {
  budget.values += 1;
  if (budget.values > DIAGRAM_MODEL_LIMITS.values) {
    issues.push(diagnostic('resource-limit', path, 'The document holds more values than the limit allows.'));
    return false;
  }
  if (depth > DIAGRAM_MODEL_LIMITS.depth) {
    issues.push(diagnostic('resource-limit', path, 'The value is nested deeper than the limit allows.'));
    return false;
  }
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return true;
  }
  if (typeof value === 'number') {
    if (Number.isFinite(value)) {
      return true;
    }
    issues.push(diagnostic('invalid-json', path, 'Numbers must be finite.'));
    return false;
  }
  if (Array.isArray(value)) {
    let valid = true;
    for (let index = 0; index < value.length; index += 1) {
      valid = checkJson(value[index], `${path}/${index}`, issues, budget, depth + 1) && valid;
      if (budget.values > DIAGRAM_MODEL_LIMITS.values) {
        return false;
      }
    }
    return valid;
  }
  if (isPlainObject(value)) {
    let valid = true;
    for (const key of Object.keys(value)) {
      valid = checkJson(value[key], path + pointer(key), issues, budget, depth + 1) && valid;
      if (budget.values > DIAGRAM_MODEL_LIMITS.values) {
        return false;
      }
    }
    return valid;
  }
  issues.push(diagnostic('invalid-json', path, 'Only JSON values are allowed: no functions, undefined, class instances or symbols.'));
  return false;
}

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

export function deepEqual(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') {
    return false;
  }
  if (Array.isArray(left)) {
    if (!Array.isArray(right) || left.length !== right.length) {
      return false;
    }
    for (let index = 0; index < left.length; index += 1) {
      if (!deepEqual(left[index], right[index])) {
        return false;
      }
    }
    return true;
  }
  if (Array.isArray(right)) {
    return false;
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord).filter((key) => leftRecord[key] !== undefined);
  const rightKeys = Object.keys(rightRecord).filter((key) => rightRecord[key] !== undefined);
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }
  for (const key of leftKeys) {
    if (!Object.prototype.hasOwnProperty.call(rightRecord, key) || !deepEqual(leftRecord[key], rightRecord[key])) {
      return false;
    }
  }
  return true;
}

export function withoutUndefined<T extends object>(record: T): T {
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value !== undefined) {
      copy[key] = value;
    }
  }
  return copy as T;
}
