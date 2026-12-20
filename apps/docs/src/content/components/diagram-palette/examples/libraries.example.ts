import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  type DiagramModelInput,
  type DiagramNode,
  DiagramSymbolRegistry,
  createDiagramSymbolNode,
} from '@tectra-ng/diagram/model';
import { createDiagramLibraries } from '@tectra-ng/diagram/palette';
import { TxSelectButton } from '@tectra-ng/ui/select-button';

const libraries = createDiagramLibraries();
const registry = new DiagramSymbolRegistry();
libraries.flatMap((library) => library.symbols).forEach((symbol) => registry.register(symbol));

@Component({
  selector: 'diagram-palette-libraries-example',
  imports: [TxDiagram, TxDiagramViewport, TxSelectButton, FormsModule],
  template: `
    <div class="layout">
      <tx-select-button
        ariaLabel="Library"
        size="small"
        [options]="choices"
        optionLabel="name"
        optionValue="id"
        [allowEmpty]="false"
        [(ngModel)]="library"
      />
      @for (model of [gallery()]; track model) {
        <tx-diagram [value]="model" [symbols]="registry">
          <tx-diagram-viewport label="Symbol library" autoFit class="canvas" />
        </tx-diagram>
      }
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
      height: 24rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramPaletteLibrariesExample {
  readonly registry = registry;
  readonly choices = libraries.map((library) => ({ id: library.id, name: library.name }));
  readonly library = signal(libraries[1].id);

  readonly gallery = computed<DiagramModelInput>(() => {
    const library = libraries.find((item) => item.id === this.library()) ?? libraries[0];
    const nodes: DiagramNode[] = library.symbols.map((symbol, index) =>
      createDiagramSymbolNode(symbol, {
        id: `cell-${index}`,
        pageId: 'page',
        layerId: 'layer',
        bounds: {
          x: (index % 4) * 180 + (120 - symbol.width) / 2,
          y: Math.floor(index / 4) * 150 + (80 - symbol.height) / 2,
          width: symbol.width,
          height: symbol.height,
        },
        data: { title: symbol.name },
        labels: [
          {
            id: `cell-${index}-label`,
            text: symbol.name,
            position: { x: symbol.width / 2, y: symbol.height + 18 },
            align: 'center',
          },
        ],
      }),
    );
    return { nodes };
  });
}
