import type { DiagramCommand, DiagramStore } from '@tectra-ng/diagram/model';
import type { DiagramNotationEditResult } from './notation.types';

let counter = 0;

/** Commits the commands of a notation edit as one user transaction. */
export function commitDiagramNotationEdit(store: DiagramStore, commands: readonly DiagramCommand[], createdIds: readonly string[] = []): DiagramNotationEditResult {
  if (commands.length === 0) {
    return { status: 'noop' };
  }
  counter += 1;
  const result = store.transact({ id: `tx-notation-${counter}-${Date.now().toString(36)}`, origin: { kind: 'user' }, commands });
  if (result.status === 'committed' || result.status === 'pending') {
    return { status: result.status, createdIds };
  }
  if (result.status === 'noop') {
    return { status: 'noop' };
  }
  return { status: 'rejected', message: result.diagnostics[0]?.message ?? 'The change was rejected.' };
}

/** A failed edit with a message. */
export function rejectDiagramNotationEdit(message: string): DiagramNotationEditResult {
  return { status: 'rejected', message };
}

/** An id that is not used in the model yet: `prefix`, `prefix-2`, `prefix-3` … */
export function freeDiagramNotationId(taken: (id: string) => boolean, prefix: string): string {
  if (!taken(prefix)) {
    return prefix;
  }
  let index = 2;
  while (taken(`${prefix}-${index}`)) {
    index += 1;
  }
  return `${prefix}-${index}`;
}
