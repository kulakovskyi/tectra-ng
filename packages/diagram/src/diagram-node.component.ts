import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, TemplateRef, type Type, afterNextRender, computed, effect, inject, input, untracked } from '@angular/core';
import { type DiagramLabel, type DiagramSceneNode, type DiagramSymbolDefinition, diagramShapePolygon, invertDiagramMatrix, transformDiagramPoint } from '@tectra-ng/diagram/model';
import { TX_DIAGRAM_NODE, type TxDiagramNodeState } from './diagram-node-context';
import { TxDiagramSymbolView } from './diagram-symbol.component';
import { TxDiagram } from './diagram.component';
import type { TxDiagramBand, TxDiagramNodeContext, TxDiagramNodePortsContext } from './diagram.types';
import { injectTokens } from '@tectra-ng/core/config';
import { DIAGRAM_THEME } from './diagram.theme';
import { provideTxIconDefaults } from '@tectra-ng/icons';
import { DIAGRAM_ICON_DEFAULTS } from './diagram.icons';

const LABEL_ALIGN = { start: '0%', center: '-50%', end: '-100%' } as const;
const LABEL_BASELINE = { top: '0%', middle: '-50%', bottom: '-100%', baseline: '-80%' } as const;

/** One node on the canvas; rendered by `tx-diagram-viewport`. */
@Component({
  selector: 'tx-diagram-node',
  imports: [NgTemplateOutlet, NgComponentOutlet, TxDiagramSymbolView],
  template: `
    @let box = entry().localBounds;
    @if (symbol(); as definition) {
      <tx-diagram-symbol [symbol]="definition" />
    } @else if (!plain()) {
      <svg class="tx-diagram-node-shape" aria-hidden="true" [attr.viewBox]="box.x + ' ' + box.y + ' ' + box.width + ' ' + box.height">
        @switch (entry().shape) {
          @case ('ellipse') {
            <ellipse [attr.cx]="box.x + box.width / 2" [attr.cy]="box.y + box.height / 2" [attr.rx]="box.width / 2" [attr.ry]="box.height / 2" />
          }
          @case ('diamond') {
            <polygon [attr.points]="diamond()" />
          }
          @default {
            <rect [attr.x]="box.x" [attr.y]="box.y" [attr.width]="box.width" [attr.height]="box.height" />
          }
        }
      </svg>
    }
    <div class="tx-diagram-node-content" [style.clip-path]="contentClip()">
      @if (component(); as component) {
        <ng-container *ngComponentOutlet="component; injector: injector" />
      } @else if (template(); as template) {
        <ng-container [ngTemplateOutlet]="template" [ngTemplateOutletContext]="context()" [ngTemplateOutletInjector]="injector" />
      } @else if (unavailable()) {
        <span class="tx-diagram-node-unavailable">{{ unavailableText() }}</span>
      }
      @if (band(); as band) {
        @if (band.header; as header) {
          <div
            class="tx-diagram-band-header"
            [class.tx-diagram-band-header--vertical]="band.vertical"
            [style.left.px]="header.x - box.x"
            [style.top.px]="header.y - box.y"
            [style.width.px]="header.width"
            [style.height.px]="header.height"
          >
            <span class="tx-diagram-band-title">{{ band.title }}</span>
          </div>
        }
        @for (phase of band.phases; track phase.id) {
          <div
            class="tx-diagram-band-header tx-diagram-phase-header"
            [class.tx-diagram-band-header--vertical]="!!band.phaseVertical"
            [style.left.px]="phase.header.x - box.x"
            [style.top.px]="phase.header.y - box.y"
            [style.width.px]="phase.header.width"
            [style.height.px]="phase.header.height"
          >
            <span class="tx-diagram-band-title">{{ phase.title }}</span>
          </div>
        }
      }
      @for (label of labels(); track label.id) {
        <span
          class="tx-diagram-label"
          [class.tx-diagram-label--inside]="label.layout === 'centered-inside'"
          [attr.data-label-id]="label.id"
          [style.left.px]="label.layout === 'centered-inside' ? null : label.position.x - box.x"
          [style.top.px]="label.layout === 'centered-inside' ? null : label.position.y - box.y"
          [style.transform]="labelTransform(label)"
          [style.text-align]="label.align ?? (label.layout === 'centered-inside' ? 'center' : 'start')"
          [style.font-family]="label.font?.family"
          [style.font-size.px]="label.font?.size"
          [style.font-weight]="label.font?.weight"
          [style.color]="label.font?.color"
          >{{ label.text }}</span
        >
      }
    </div>
    @if (portsTemplate(); as ports) {
      <div class="tx-diagram-node-ports" [attr.data-active]="portsActive() || null">
        <ng-container [ngTemplateOutlet]="ports" [ngTemplateOutletContext]="portsContext()" [ngTemplateOutletInjector]="injector" />
      </div>
    } @else {
      @for (port of entry().ports; track port.id) {
        <span class="tx-diagram-port" aria-hidden="true" [attr.data-port-id]="port.id" [style.left.px]="port.local.x - box.x" [style.top.px]="port.local.y - box.y"></span>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tx-diagram-node',
    role: 'group',
    '[attr.aria-label]': 'ariaLabel()',
    '[attr.data-node-id]': 'entry().id',
    '[attr.data-node-type]': 'entry().node.type',
    '[attr.data-shape]': 'entry().shape',
    '[attr.data-selected]': 'selected()',
    '[attr.data-hovered]': 'hovered() || null',
    '[attr.data-ports-active]': 'portsActive() || null',
    '[attr.data-measure]': 'measure() || null',
    '[attr.data-symbol]': 'symbol()?.id ?? null',
    '[attr.data-band]': 'entry().node.pool ? "pool" : entry().node.laneOf ? "lane" : null',
    '[attr.data-collapsed]': 'band()?.collapsed || null',
    '[attr.data-focused]': 'focused() || null',
    '[attr.data-container]': '!!entry().node.container || null',
    '[attr.data-frame]': 'entry().node.frame || null',
    '[attr.data-templated]': '!!template() || !!component() || null',
    '[style.width.px]': 'entry().localBounds.width',
    '[style.height.px]': 'entry().localBounds.height',
    '[style.transform]': 'transform()',
    '[style.z-index]': 'zIndex()',
    '[style.clip-path]': 'clipPath()',
  },
  viewProviders: [provideTxIconDefaults(DIAGRAM_ICON_DEFAULTS)],
})
export class TxDiagramNodeView {
  private readonly diagramTheme = injectTokens(DIAGRAM_THEME);

  readonly entry = input.required<DiagramSceneNode>();
  readonly template = input<TemplateRef<TxDiagramNodeContext> | null>(null);
  readonly component = input<Type<unknown> | null>(null);
  readonly selected = input(false);
  readonly hovered = input(false);
  readonly focused = input(false);
  readonly zIndex = input(0);
  readonly zoom = input(1);
  readonly name = input('');
  readonly unavailable = input(false);
  readonly unavailableText = input('');
  readonly selectedText = input('{name}');
  readonly portsTemplate = input<TemplateRef<TxDiagramNodePortsContext> | null>(null);
  readonly portsActive = input(false);

  readonly portsContext = computed<TxDiagramNodePortsContext>(() => ({ $implicit: this.entry().node, geometry: this.entry(), active: this.portsActive() }));

  readonly plain = computed(() => this.entry().node.type === 'text' || !!this.template() || !!this.component());

  readonly state: TxDiagramNodeState = {
    node: computed(() => this.entry().node),
    geometry: this.entry,
    selected: this.selected,
    zoom: this.zoom,
  };
  readonly injector = Injector.create({ providers: [{ provide: TX_DIAGRAM_NODE, useValue: this.state }], parent: inject(Injector) });
  readonly band = input<TxDiagramBand | null>(null);
  readonly symbol = input<DiagramSymbolDefinition | null>(null);
  readonly measure = input(false);
  private readonly root = inject(TxDiagram, { optional: true });
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private observer: ResizeObserver | null = null;
  readonly labels = computed(() => (this.band() ? [] : this.entry().node.labels));
  readonly ariaLabel = computed(() => (this.selected() ? this.selectedText().replace('{name}', this.name()) : this.name()));

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      this.observer?.disconnect();
      if (untracked(this.measure)) {
        this.root?.sceneCache()?.setMeasurement(untracked(this.entry).id, null);
      }
    });
    afterNextRender(() => {
      effect(
        () => {
          const measure = this.measure();
          this.root?.measurementEpoch();
          const id = this.entry().id;
          this.observer?.disconnect();
          this.observer = null;
          const content = this.element.querySelector<HTMLElement>('.tx-diagram-node-content');
          if (!measure || !content) {
            return;
          }
          const write = () => untracked(() => this.root?.sceneCache()?.setMeasurement(id, { width: Math.max(1, Math.ceil(content.offsetWidth)), height: Math.max(1, Math.ceil(content.offsetHeight)) }));
          write();
          if (typeof ResizeObserver !== 'undefined') {
            this.observer = new ResizeObserver(write);
            this.observer.observe(content);
          }
        },
        { injector: this.injector },
      );
    });
  }

  readonly transform = computed(() => {
    const { transform: m, localBounds: box } = this.entry();
    const e = m.a * box.x + m.c * box.y + m.e;
    const f = m.b * box.x + m.d * box.y + m.f;
    return `matrix(${m.a}, ${m.b}, ${m.c}, ${m.d}, ${e}, ${f})`;
  });

  readonly diamond = computed(() => {
    const box = this.entry().localBounds;
    return diagramShapePolygon('diamond', box.width, box.height, box.x, box.y)
      .map((point) => `${point.x},${point.y}`)
      .join(' ');
  });

  readonly contentClip = computed(() => {
    const { shape, localBounds: box, node } = this.entry();
    if (shape === 'rectangle' || node.type === 'symbol') {
      return null;
    }
    const points = diagramShapePolygon(shape, box.width, box.height).map((point) => `${point.x}px ${point.y}px`);
    return `polygon(${points.join(', ')})`;
  });

  readonly clipPath = computed(() => {
    const { clip, transform, localBounds: box } = this.entry();
    const inverse = clip ? invertDiagramMatrix(transform) : null;
    if (!clip || !inverse) {
      return null;
    }
    const points = clip.map((point) => transformDiagramPoint(inverse, point)).map((point) => `${point.x - box.x}px ${point.y - box.y}px`);
    return `polygon(${points.join(', ')})`;
  });

  readonly context = computed<TxDiagramNodeContext>(() => ({
    $implicit: this.entry().node,
    node: this.entry().node,
    geometry: this.entry(),
    selected: this.selected(),
    zoom: this.zoom(),
  }));

  labelTransform(label: DiagramLabel): string | null {
    if (label.layout === 'centered-inside') {
      return label.rotation ? `rotate(${label.rotation}deg)` : null;
    }
    const x = LABEL_ALIGN[label.align ?? 'start'];
    const y = LABEL_BASELINE[label.verticalAlign ?? 'baseline'];
    return `translate(${x}, ${y})${label.rotation ? ` rotate(${label.rotation}deg)` : ''}`;
  }
}
