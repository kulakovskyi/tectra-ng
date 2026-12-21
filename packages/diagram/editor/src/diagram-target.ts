import { type Signal, computed, inject } from '@angular/core';
import { TxDiagram } from '@tectra-ng/diagram';

/** The diagram a part works on: its `for` input, else the `tx-diagram` it sits in. */
export function injectDiagramTarget(target: Signal<TxDiagram | undefined>): Signal<TxDiagram | null> {
  const parent = inject(TxDiagram, { optional: true });
  return computed(() => target() ?? parent);
}

/** Icons of the built-in commands. */
export const TX_DIAGRAM_COMMAND_ICONS: Readonly<Record<string, string>> = {
  undo: 'undo',
  redo: 'redo',
  delete: 'trash',
  duplicate: 'clone',
  copy: 'copy',
  cut: 'scissors',
  paste: 'clipboard',
  rotate: 'refresh',
  'rotate-back': 'replay',
  front: 'angle-double-up',
  back: 'angle-double-down',
  forward: 'angle-up',
  backward: 'angle-down',
  'align-left': 'align-left',
  'align-x': 'align-center',
  'align-right': 'align-right',
  'align-top': 'arrow-up',
  'align-y': 'arrows-v',
  'align-bottom': 'arrow-down',
  'distribute-x': 'arrows-h',
  'distribute-y': 'arrows-v',
  fit: 'expand',
  'fit-selection': 'arrows-alt',
  'zoom-in': 'search-plus',
  'zoom-out': 'search-minus',
};
