import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, type SafeUrl } from '@angular/platform-browser';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  type DiagramRasterOptions,
  captureDiagramViewport,
  renderDiagramRaster,
} from '@tectra-ng/diagram/export';
import type { DiagramModelInput } from '@tectra-ng/diagram/model';
import { TxButton } from '@tectra-ng/ui/button';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

type Choice = 'png' | 'jpeg' | 'tiles';

const MODEL: DiagramModelInput = {
  nodes: ['Ideas', 'Draft', 'Review', 'Publish'].map((text, index) => ({
    id: text.toLowerCase(),
    type: index === 0 ? 'ellipse' : 'rectangle',
    bounds: { x: index * 170, y: index % 2 === 0 ? 0 : 60, width: 120, height: 48 },
    labels: [
      {
        id: `${text.toLowerCase()}-label`,
        text,
        position: { x: 0, y: 0 },
        layout: 'centered-inside',
      },
    ],
  })),
  connectors: ['ideas', 'draft', 'review'].map((id, index) => ({
    id: `${id}-next`,
    type: 'bezier' as const,
    source: { kind: 'node' as const, nodeId: id },
    target: { kind: 'node' as const, nodeId: ['draft', 'review', 'publish'][index] },
    targetDecorator: { kind: 'arrow' as const, size: 8 },
  })),
};

@Component({
  selector: 'diagram-export-raster-example',
  imports: [TxDiagram, TxDiagramViewport, TxButton, TxSelectButton, FormsModule],
  template: `
    <div class="layout">
      <tx-diagram [value]="model">
        <tx-diagram-viewport #viewport label="Writing flow" autoFit class="canvas" />
      </tx-diagram>
      <div class="flex">
        <tx-select-button
          ariaLabel="Output"
          size="small"
          [options]="choices"
          [allowEmpty]="false"
          [(ngModel)]="choice"
        />
        <tx-select-button
          ariaLabel="Scale"
          size="small"
          [options]="scales"
          [allowEmpty]="false"
          [(ngModel)]="scale"
        />
        <button
          txButton
          size="small"
          icon="image"
          label="Render"
          [loading]="busy()"
          (click)="render()"
        ></button>
      </div>
      @if (images().length > 0) {
        <div class="images" [class.checkered]="choice() === 'png'">
          @for (image of images(); track $index) {
            <img
              [src]="image"
              [alt]="choice() === 'tiles' ? 'Tile ' + ($index + 1) : 'Rendered diagram'"
            />
          }
        </div>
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
    .canvas {
      height: 14rem;
    }
    .images {
      display: flex;
      flex-wrap: wrap;
      gap: var(--tx-space-2);
      align-items: start;
    }
    .images img {
      max-width: 100%;
      border: 1px solid var(--tx-surface-border);
      border-radius: var(--tx-radius-sm);
    }
    .checkered img {
      background: repeating-conic-gradient(var(--tx-surface-100) 0 25%, var(--tx-surface-0) 0 50%) 0
        0 / 16px 16px;
    }
    .status {
      margin: 0;
      color: var(--tx-text-muted);
      font-size: var(--tx-font-size-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramExportRasterExample {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly viewport = viewChild.required<TxDiagramViewport>('viewport');
  private urls: string[] = [];
  readonly model = MODEL;
  readonly choices = [
    { label: 'PNG, transparent', value: 'png' },
    { label: 'JPEG, 80%', value: 'jpeg' },
    { label: 'PNG tiles', value: 'tiles' },
  ];
  readonly scales = [
    { label: '1×', value: 1 },
    { label: '2×', value: 2 },
  ];
  readonly choice = signal<Choice>('png');
  readonly scale = signal(1);
  readonly busy = signal(false);
  readonly images = signal<SafeUrl[]>([]);
  readonly status = signal('Render the diagram to an image.');
  readonly options = computed<DiagramRasterOptions>(() => {
    switch (this.choice()) {
      case 'png':
        return { format: 'png', background: 'transparent', scale: this.scale() };
      case 'jpeg':
        return { format: 'jpeg', background: '#ffffff', quality: 0.8, scale: this.scale() };
      default:
        return { format: 'png', scale: this.scale(), mode: 'tiles', tileSize: 256 };
    }
  });

  async render(): Promise<void> {
    this.busy.set(true);
    this.urls.forEach((url) => URL.revokeObjectURL(url));
    this.urls = [];
    try {
      const captured = await captureDiagramViewport(this.viewport(), {
        padding: 16,
        ...(this.choice() === 'png' ? { background: 'transparent' } : {}),
      });
      if (!captured.ok) {
        this.status.set(captured.diagnostics[0].message);
        return;
      }
      const tiles: Blob[] = [];
      const result = await renderDiagramRaster(captured.value, this.options(), (tile) => {
        tiles.push(tile.blob);
      });
      if (!result.ok) {
        this.status.set(result.diagnostics[0].message);
        return;
      }
      this.urls = tiles.map((blob) => URL.createObjectURL(blob));
      this.images.set(this.urls.map((url) => this.sanitizer.bypassSecurityTrustUrl(url)));
      const bytes = tiles.reduce((sum, blob) => sum + blob.size, 0);
      this.status.set(
        `${result.value.width} × ${result.value.height} px in ${result.value.tiles} image${result.value.tiles === 1 ? '' : 's'}, ${Math.round(bytes / 1024)} kB.`,
      );
    } finally {
      this.busy.set(false);
    }
  }
}
