import { Directive, TemplateRef, inject, input } from '@angular/core';
import type { TxDiagramNodeContext } from './diagram.types';

/**
 * Template of the nodes of one type: `<ng-template txDiagramNode="task" let-node let-geometry="geometry">` or
 * `*txDiagramNode="'task'; let node"`. Without a type it renders every node that has no template of its own.
 */
@Directive({ selector: '[txDiagramNode]' })
export class TxDiagramNodeTemplate {
  readonly type = input<string | undefined>(undefined, { alias: 'txDiagramNode' });
  readonly template = inject<TemplateRef<TxDiagramNodeContext>>(TemplateRef);

  static ngTemplateContextGuard(_directive: TxDiagramNodeTemplate, context: unknown): context is TxDiagramNodeContext {
    return !!context;
  }
}
