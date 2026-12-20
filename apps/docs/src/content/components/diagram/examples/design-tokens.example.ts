import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import type { TectraDeepPartial, TectraDiagramTokens } from '@tectra-ng/themes';

const label = (id: string, text: string) => [
  { id: `${id}-label`, text, position: { x: 0, y: 0 }, layout: 'centered-inside' as const },
];

@Component({
  selector: 'diagram-design-tokens-example',
  imports: [TxDiagram, TxDiagramViewport],
  template: `
    <tx-diagram [value]="flow">
      <tx-diagram-viewport label="Blueprint look" autoFit class="canvas" [dt]="blueprint" />
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .canvas {
      height: 18rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramDesignTokensExample {
  readonly blueprint: TectraDeepPartial<TectraDiagramTokens> = {
    root: { background: 'light-dark(#eef5fb, #0d2233)', color: 'light-dark(#0c3553, #dcefff)' },
    grid: { color: 'light-dark(#c4dbee, #23465f)' },
    node: {
      fill: 'light-dark(#f8fcff, #112a3b)',
      stroke: 'light-dark(#316580, #94c9e5)',
      radius: '4px',
    },
    connector: { color: 'light-dark(#316580, #94c9e5)' },
  };
  readonly flow: DiagramModelInput = {
    nodes: [
      {
        id: 'plan',
        type: 'rectangle',
        bounds: { x: 0, y: 0, width: 140, height: 70 },
        labels: label('plan', 'Plan'),
      },
      {
        id: 'build',
        type: 'rectangle',
        bounds: { x: 220, y: 0, width: 140, height: 70 },
        labels: label('build', 'Build'),
      },
      {
        id: 'measure',
        type: 'ellipse',
        bounds: { x: 440, y: 0, width: 140, height: 70 },
        labels: label('measure', 'Measure'),
      },
    ],
    connectors: [
      {
        id: 'a',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'plan' },
        target: { kind: 'node', nodeId: 'build' },
        targetDecorator: { kind: 'arrow', size: 9 },
      },
      {
        id: 'b',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'build' },
        target: { kind: 'node', nodeId: 'measure' },
        targetDecorator: { kind: 'arrow', size: 9 },
      },
    ],
  };
}
