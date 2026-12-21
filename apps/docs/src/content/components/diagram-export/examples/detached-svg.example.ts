import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, type SafeUrl } from '@angular/platform-browser';
import { type DiagramExportAdapter, exportDiagramSvg } from '@tectra-ng/diagram/export';
import { type DiagramModelInput, createDiagramModel } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';
import { TxToggleSwitch } from '@tectra-ng/ui/toggle-switch';

const MODEL: DiagramModelInput = {
  nodes: [
    {
      id: 'start',
      type: 'ellipse',
      bounds: { x: 0, y: 20, width: 110, height: 48 },
      labels: [
        {
          id: 'start-label',
          text: 'Order in',
          position: { x: 0, y: 0 },
          layout: 'centered-inside',
        },
      ],
    },
    {
      id: 'check',
      type: 'diamond',
      bounds: { x: 170, y: 0, width: 120, height: 88 },
      labels: [
        { id: 'check-label', text: 'Paid?', position: { x: 0, y: 0 }, layout: 'centered-inside' },
      ],
    },
    {
      id: 'pack',
      type: 'card',
      bounds: { x: 360, y: 14, width: 150, height: 60 },
      data: { title: 'Pack', detail: 'Warehouse B' },
    },
  ],
  connectors: [
    {
      id: 'a',
      type: 'straight',
      source: { kind: 'node', nodeId: 'start' },
      target: { kind: 'node', nodeId: 'check' },
      targetDecorator: { kind: 'arrow', size: 8 },
    },
    {
      id: 'b',
      type: 'straight',
      source: { kind: 'node', nodeId: 'check' },
      target: { kind: 'node', nodeId: 'pack' },
      targetDecorator: { kind: 'arrow', size: 8 },
      labels: [{ id: 'b-label', text: 'yes', position: { x: 0, y: -10 } }],
    },
  ],
};

const card: DiagramExportAdapter = ({ node, width, height, theme }) => [
  {
    kind: 'rect',
    bounds: { x: 0, y: 0, width, height },
    radius: 12,
    fill: theme.nodeFill,
    stroke: theme.nodeStroke,
    strokeWidth: 1,
  },
  {
    kind: 'text',
    x: 14,
    y: 24,
    lines: [String(node.data?.['title'] ?? '')],
    size: 14,
    weight: 600,
    color: theme.text,
    family: theme.fontFamily,
  },
  {
    kind: 'text',
    x: 14,
    y: 44,
    lines: [String(node.data?.['detail'] ?? '')],
    size: 12,
    color: theme.muted,
    family: theme.fontFamily,
  },
];

@Component({
  selector: 'diagram-export-detached-svg-example',
  imports: [TxButton, TxSelectButton, TxToggleSwitch, FormsModule],
  template: `
    <div class="layout">
      <div class="flex">
        <tx-select-button
          ariaLabel="Colours"
          size="small"
          [options]="schemes"
          [allowEmpty]="false"
          [(ngModel)]="scheme"
        />
        <tx-toggle-switch size="small" label="Card adapter" [(ngModel)]="adapter" />
        <button txButton size="small" icon="image" label="Export SVG" (click)="export()"></button>
      </div>
      @if (preview(); as url) {
        <img class="preview" [src]="url" alt="Exported order flow" />
      }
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
    .preview {
      max-width: 100%;
      border: 1px solid var(--tx-surface-border);
      border-radius: var(--tx-radius-md);
      justify-self: start;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExportDetachedSvgExample {
  private readonly sanitizer = inject(DomSanitizer);
  readonly schemes = [
    { label: 'Light', value: 'light' },
    { label: 'Dark', value: 'dark' },
  ];
  readonly scheme = signal<'light' | 'dark'>('light');
  readonly adapter = signal(true);
  readonly preview = signal<SafeUrl | null>(null);
  readonly status = signal('Export the flow to see the SVG.');

  async export(): Promise<void> {
    const created = createDiagramModel(MODEL);
    if (!created.ok) {
      return;
    }
    const result = await exportDiagramSvg(created.value, {
      colorScheme: this.scheme(),
      padding: 16,
      adapters: this.adapter() ? { card } : {},
    });
    if (!result.ok) {
      this.preview.set(null);
      this.status.set(result.diagnostics.map((entry) => entry.message).join(' '));
      return;
    }
    const svg = result.value[0];
    this.preview.set(
      this.sanitizer.bypassSecurityTrustUrl(
        `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.svg)}`,
      ),
    );
    this.status.set(
      `${svg.width} × ${svg.height} px, ${svg.svg.length.toLocaleString('en-US')} bytes.`,
    );
  }
}
