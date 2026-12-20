import { Directive, type Type, input } from '@angular/core';

/**
 * Renders the nodes of a type with a component: `<ng-container [txDiagramNodeComponent]="TaskCard" nodeType="task" />`.
 * The component injects `TX_DIAGRAM_NODE` for the node, its geometry, selection and zoom. A component wins over a
 * template of the same type; without `nodeType` it renders every node that has nothing of its own.
 */
@Directive({ selector: '[txDiagramNodeComponent]' })
export class TxDiagramNodeComponent {
  readonly component = input.required<Type<unknown>>({ alias: 'txDiagramNodeComponent' });
  readonly nodeType = input<string | undefined>(undefined);
}
