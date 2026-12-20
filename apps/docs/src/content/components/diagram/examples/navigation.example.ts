import { ChangeDetectionStrategy, Component, computed, viewChild } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramModelInput, DiagramNavigationOptions } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxTag } from '@tectra-ng/ui/tag';

const box = (id: string, x: number, y: number, text: string) => ({
  id,
  type: 'rectangle',
  bounds: { x, y, width: 140, height: 64 },
  labels: [
    { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
  ],
});

@Component({
  selector: 'diagram-navigation-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxTag],
  template: `
    <div class="layout">
      <div class="flex">
        <button
          txButton
          size="small"
          severity="secondary"
          icon="minus"
          aria-label="Zoom out"
          (click)="session()?.zoomBy(-1)"
        ></button>
        <tx-tag severity="secondary" [value]="zoom()" />
        <button
          txButton
          size="small"
          severity="secondary"
          icon="plus"
          aria-label="Zoom in"
          (click)="session()?.zoomBy(1)"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Fit"
          (click)="session()?.fit()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Show the far node"
          (click)="session()?.frame('far')"
        ></button>
        <button
          txButton
          size="small"
          [severity]="tool() === 'pan' ? 'primary' : 'secondary'"
          icon="arrows-alt"
          label="Pan tool"
          [attr.aria-pressed]="tool() === 'pan'"
          (click)="session()?.setTool(tool() === 'pan' ? 'select' : 'pan')"
        ></button>
      </div>
      <tx-diagram #diagram [value]="map" [navigationOptions]="limits">
        <tx-diagram-viewport label="A wide map" autoFit class="canvas" />
      </tx-diagram>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .layout {
      display: grid;
      gap: var(--tx-space-3);
    }
    .canvas {
      height: 20rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramNavigationExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');

  readonly limits: DiagramNavigationOptions = { minZoom: 0.25, maxZoom: 3, fitMaxZoom: 1 };
  readonly session = computed(() => this.diagram().session());
  readonly zoom = computed(
    () => `${Math.round((this.diagram().interaction()?.viewport.zoom ?? 1) * 100)}%`,
  );
  readonly tool = computed(() => this.diagram().interaction()?.tool ?? 'select');

  readonly map: DiagramModelInput = {
    nodes: [
      box('home', 0, 0, 'Start here'),
      box('north', 220, -160, 'North'),
      box('east', 460, 40, 'East'),
      box('far', 1800, 600, 'Far away'),
    ],
    connectors: [
      {
        id: 'home-north',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'home' },
        target: { kind: 'node', nodeId: 'north' },
      },
      {
        id: 'home-east',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'home' },
        target: { kind: 'node', nodeId: 'east' },
      },
      {
        id: 'east-far',
        type: 'bezier',
        source: { kind: 'node', nodeId: 'east' },
        target: { kind: 'node', nodeId: 'far' },
        strokeDash: [6, 4],
      },
    ],
  };
}
