import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import { type DiagramModelInput, DiagramSymbolRegistry } from '@tectra-ng/diagram/model';
import {
  TxDiagramPalette,
  captureDiagramPaletteItem,
  createDiagramLibraries,
  createDiagramLibraryPalette,
  registerDiagramPaletteSymbols,
} from '@tectra-ng/diagram/palette';
import { TxButton } from '@tectra-ng/ui/button';

@Component({
  selector: 'diagram-palette-palette-example',
  imports: [TxDiagram, TxDiagramViewport, TxDiagramPalette, TxButton],
  template: `
    <div class="layout">
      <div class="side">
        <tx-diagram-palette [for]="diagram" [palette]="palette()" />
        <button
          txButton
          size="small"
          severity="secondary"
          label="Save selection to the palette"
          [disabled]="!canSave()"
          (click)="save()"
        ></button>
      </div>
      <tx-diagram #diagram [value]="board" [symbols]="registry">
        <tx-diagram-viewport label="Board" class="canvas" />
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
      grid-template-columns: 17rem 1fr;
      gap: var(--tx-space-3);
    }
    .side {
      display: grid;
      align-content: start;
      gap: var(--tx-space-3);
      max-height: 30rem;
      overflow: auto;
    }
    .canvas {
      height: 30rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramPalettePaletteExample {
  private readonly diagram = viewChild.required<TxDiagram>('diagram');
  private saved = 0;
  readonly registry = new DiagramSymbolRegistry();
  readonly palette = signal(createDiagramLibraryPalette(createDiagramLibraries()));
  readonly board: DiagramModelInput = { nodes: [] };

  readonly canSave = computed(() => (this.diagram().interaction()?.selectedIds.length ?? 0) > 0);

  constructor() {
    registerDiagramPaletteSymbols(this.registry, this.palette());
  }

  save(): void {
    const diagram = this.diagram();
    const model = diagram.model();
    const scene = diagram.scene();
    this.saved += 1;
    const item =
      model && scene
        ? captureDiagramPaletteItem(model, scene, diagram.interaction()?.selectedIds ?? [], {
            id: `saved-${this.saved}`,
            name: `Saved ${this.saved}`,
            category: 'Saved',
          })
        : null;
    if (item) {
      this.palette.update((palette) => ({ ...palette, items: [item, ...palette.items] }));
    }
  }
}
