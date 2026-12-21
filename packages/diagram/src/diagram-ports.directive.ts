import { DestroyRef, Directive, ElementRef, InjectionToken, TemplateRef, afterNextRender, computed, inject, input } from '@angular/core';
import type { DiagramPoint } from '@tectra-ng/diagram/model';
import { TX_DIAGRAM_NODE } from './diagram-node-context';
import type { TxDiagramNodePortsContext } from './diagram.types';
import { injectTokens } from '@tectra-ng/core/config';
import { DIAGRAM_THEME } from './diagram.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { DIAGRAM_ICON_DEFAULTS } from './diagram.icons';

/** What a port control needs from its canvas. */
export interface TxDiagramPortHost {
  /** Starts or ends a connection from a pointer press on a port control. */
  portDown(event: PointerEvent, nodeId: string, portId: string): void;
  /** Starts or ends a connection from Enter or Space on a port control. */
  portKey(event: KeyboardEvent, nodeId: string, portId: string): void;
  /** Stores the node-local centre of a port control, or drops it. */
  measurePort(nodeId: string, portId: string, point: DiagramPoint | null): void;
  /** Accessible name of a port control. */
  portLabel(nodeId: string, portId: string): string;
}

/** The canvas of port controls; provided by `tx-diagram-viewport`. */
export const TX_DIAGRAM_PORT_HOST = new InjectionToken<TxDiagramPortHost>('TX_DIAGRAM_PORT_HOST');

/**
 * Template of custom port controls of one node type, drawn over the node instead of the built-in port dots:
 * `<ng-template txDiagramNodePorts="task" let-node let-active="active">`. Without a type it serves every node type
 * that has no template of its own.
 */
@Directive({ selector: '[txDiagramNodePorts]' })
export class TxDiagramNodePorts {
  readonly type = input<string | undefined>(undefined, { alias: 'txDiagramNodePorts' });
  readonly template = inject<TemplateRef<TxDiagramNodePortsContext>>(TemplateRef);

  static ngTemplateContextGuard(_directive: TxDiagramNodePorts, context: unknown): context is TxDiagramNodePortsContext {
    return !!context;
  }
}

/**
 * Makes an element inside a node the control of one of its ports: its centre becomes the port anchor, a press or
 * Enter / Space starts or ends a connection there, and it gets an accessible name.
 */
@Directive({
  selector: '[txDiagramPort]',
  host: {
    class: 'tx-diagram-port-control',
    '[attr.data-port-id]': 'portId()',
    '[attr.aria-label]': 'label()',
    '(pointerdown)': 'down($event)',
    '(keydown)': 'key($event)',
  },
  providers: [provideTxIconDefaults(DIAGRAM_ICON_DEFAULTS)],
})
export class TxDiagramPort {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);

  private readonly host = inject(TX_DIAGRAM_PORT_HOST);
  private readonly node = inject(TX_DIAGRAM_NODE);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly portId = input.required<string>({ alias: 'txDiagramPort' });

  readonly label = computed(() => this.host.portLabel(this.node.node().id, this.portId()));

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const measure = () => this.host.measurePort(this.node.node().id, this.portId(), this.centre());
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measure);
        observer.observe(this.element);
        destroyRef.onDestroy(() => observer.disconnect());
      }
      destroyRef.onDestroy(() => this.host.measurePort(this.node.node().id, this.portId(), null));
    });
  }

  down(event: PointerEvent): void {
    this.host.portDown(event, this.node.node().id, this.portId());
  }

  key(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      this.host.portKey(event, this.node.node().id, this.portId());
    }
  }

  private centre(): DiagramPoint | null {
    let x = this.element.offsetWidth / 2;
    let y = this.element.offsetHeight / 2;
    let current: HTMLElement | null = this.element;
    while (current && !current.classList.contains('tx-diagram-node')) {
      x += current.offsetLeft;
      y += current.offsetTop;
      const parent: Element | null = current.offsetParent;
      current = parent instanceof HTMLElement ? parent : null;
    }
    if (!current) {
      return null;
    }
    const box = this.node.geometry().localBounds;
    return { x: box.x + x, y: box.y + y };
  }
}
