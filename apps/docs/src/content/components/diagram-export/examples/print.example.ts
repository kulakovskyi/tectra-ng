import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  DIAGRAM_PAPER_A4,
  DIAGRAM_PAPER_LETTER,
  type DiagramPreparedPrint,
  type DiagramPrintOptions,
  captureDiagramViewport,
  createDiagramPrintPlan,
  prepareDiagramPrintDocument,
} from '@tectra-ng/diagram/export';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const MODEL: DiagramModelInput = {
  nodes: Array.from({ length: 8 }, (_, index) => ({
    id: `room-${index}`,
    type: 'rectangle',
    bounds: { x: (index % 4) * 260, y: Math.floor(index / 4) * 200, width: 220, height: 150 },
    labels: [
      {
        id: `room-${index}-label`,
        text: `Room ${index + 1}`,
        position: { x: 0, y: 0 },
        layout: 'centered-inside',
      },
    ],
  })),
};

@Component({
  selector: 'diagram-export-print-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxSelectButton, FormsModule],
  template: `
    <div class="layout">
      <tx-diagram [value]="model">
        <tx-diagram-viewport #viewport label="Floor plan" autoFit class="canvas" />
      </tx-diagram>
      <div class="flex">
        <tx-select-button
          ariaLabel="Paper"
          size="small"
          [options]="papers"
          [allowEmpty]="false"
          [(ngModel)]="paper"
        />
        <tx-select-button
          ariaLabel="Orientation"
          size="small"
          [options]="orientations"
          [allowEmpty]="false"
          [(ngModel)]="orientation"
        />
        <tx-select-button
          ariaLabel="Size"
          size="small"
          [options]="modes"
          [allowEmpty]="false"
          [(ngModel)]="mode"
        />
      </div>
      <div class="flex">
        <button
          txButton
          size="small"
          label="Prepare sheets"
          [loading]="busy()"
          (click)="prepare()"
        ></button>
        <button
          txButton
          size="small"
          icon="print"
          label="Open the print dialog"
          [disabled]="!prepared()"
          (click)="print()"
        ></button>
        <button
          txButton
          size="small"
          severity="secondary"
          label="Close"
          [disabled]="!prepared()"
          (click)="close()"
        ></button>
      </div>
      <p class="status" role="status">{{ status() }}</p>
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
      height: 16rem;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExportPrintExample {
  private readonly document = inject(DOCUMENT);
  private readonly viewport = viewChild.required<TxDiagramViewport>('viewport');
  readonly model = MODEL;
  readonly papers = [
    { label: 'A4', value: 'a4' },
    { label: 'Letter', value: 'letter' },
    { label: '160 × 240 mm', value: 'custom' },
  ];
  readonly orientations = [
    { label: 'Portrait', value: 'portrait' },
    { label: 'Landscape', value: 'landscape' },
  ];
  readonly modes = [
    { label: 'Fit on one sheet', value: 'fit' },
    { label: 'Actual size', value: 'actual' },
  ];
  readonly paper = signal<'a4' | 'letter' | 'custom'>('a4');
  readonly orientation = signal<'portrait' | 'landscape'>('landscape');
  readonly mode = signal<'fit' | 'actual'>('fit');
  readonly busy = signal(false);
  readonly prepared = signal<DiagramPreparedPrint | null>(null);
  readonly status = signal('Prepare the sheets, then open the print dialog.');
  readonly options = computed<DiagramPrintOptions>(() => ({
    paper:
      this.paper() === 'a4'
        ? DIAGRAM_PAPER_A4
        : this.paper() === 'letter'
          ? DIAGRAM_PAPER_LETTER
          : { widthMm: 160, heightMm: 240 },
    orientation: this.orientation(),
    mode: this.mode(),
  }));

  async prepare(): Promise<void> {
    this.close();
    this.busy.set(true);
    try {
      const captured = await captureDiagramViewport(this.viewport(), { padding: 16 });
      if (!captured.ok) {
        this.status.set(captured.diagnostics[0].message);
        return;
      }
      const plan = createDiagramPrintPlan([captured.value], this.options());
      if (!plan.ok) {
        this.status.set(plan.diagnostics[0].message);
        return;
      }
      const prepared = await prepareDiagramPrintDocument(plan.value, this.document, (state) => {
        if (state === 'closed') {
          this.prepared.set(null);
        }
      });
      this.prepared.set(prepared);
      this.status.set(
        `${prepared.pageCount} sheet${prepared.pageCount === 1 ? '' : 's'} of ${plan.value.paperMm.widthMm} × ${plan.value.paperMm.heightMm} mm are ready.`,
      );
    } finally {
      this.busy.set(false);
    }
  }

  print(): void {
    this.prepared()?.print();
    this.status.set('The print dialog is open.');
  }

  close(): void {
    this.prepared()?.close();
    this.prepared.set(null);
  }
}
