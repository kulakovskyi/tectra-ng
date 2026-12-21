import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { TxCodeHighlight } from '@tectra-ng/code-editor/highlight';
import { type DiagramModelInput, createDiagramModel } from '@tectra-ng/diagram/model';
import { TxMessage } from '@tectra-ng/ui/message';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const INPUTS: Record<string, DiagramModelInput> = {
  short: {
    nodes: [{ id: 'start', type: 'ellipse', bounds: { x: 0, y: 0, width: 120, height: 60 } }],
  },
  pages: {
    pages: [
      { id: 'overview', name: 'Overview' },
      { id: 'details', name: 'Details' },
    ],
    nodes: [{ id: 'start', type: 'ellipse', bounds: { x: 0, y: 0, width: 120, height: 60 } }],
  },
};

@Component({
  selector: 'diagram-model-short-input-example',
  imports: [TxSelectButton, TxCodeHighlight, TxMessage],
  template: `
    <div class="layout">
      <tx-select-button
        ariaLabel="Input"
        [options]="choices"
        [allowEmpty]="false"
        [(value)]="choice"
      />
      <div class="columns">
        <tx-code-highlight language="json" [code]="input()" ariaLabel="Input" />
        @if (result().ok) {
          <tx-code-highlight language="json" [code]="output()" ariaLabel="Completed model" />
        } @else {
          <div class="problems">
            @for (problem of result().diagnostics; track problem.path) {
              <tx-message severity="danger" [text]="problem.path + ' — ' + problem.message" />
            }
          </div>
        }
      </div>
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
    .columns {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
      gap: var(--tx-space-3);
      align-items: start;
    }
    .problems {
      display: grid;
      gap: var(--tx-space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramModelShortInputExample {
  readonly choices = [
    { label: 'One page', value: 'short' },
    { label: 'Two pages, no pageId', value: 'pages' },
  ];
  readonly choice = signal('short');
  readonly input = computed(() => JSON.stringify(INPUTS[this.choice()], null, 2));
  readonly result = computed(() => createDiagramModel(INPUTS[this.choice()]));
  readonly output = computed(() => {
    const result = this.result();
    return result.ok ? JSON.stringify(result.value, null, 2) : '';
  });
}
