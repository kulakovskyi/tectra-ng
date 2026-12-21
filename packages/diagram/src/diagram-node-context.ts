import { InjectionToken, type Signal } from '@angular/core';
import type { DiagramNode, DiagramSceneNode } from '@tectra-ng/diagram/model';

/** What a node component or a field inside a node can read about its node. */
export interface TxDiagramNodeState {
  /** The saved node. */
  readonly node: Signal<DiagramNode>;
  /** The node as drawn. */
  readonly geometry: Signal<DiagramSceneNode>;
  /** Whether it is selected. */
  readonly selected: Signal<boolean>;
  /** Current zoom of the canvas. */
  readonly zoom: Signal<number>;
}

/** The node a component or directive is rendered in; provided by every node of `tx-diagram-viewport`. */
export const TX_DIAGRAM_NODE = new InjectionToken<TxDiagramNodeState>('TX_DIAGRAM_NODE');
