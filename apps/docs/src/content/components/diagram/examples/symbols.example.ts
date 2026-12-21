import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import {
  type DiagramModelInput,
  type DiagramSymbolDefinition,
  DiagramSymbolRegistry,
  createDiagramSymbolNode,
  importDiagramSymbolSvg,
} from '@tectra-ng/diagram/model';
import { createDiagramLibraries } from '@tectra-ng/diagram/palette';

const registry = new DiagramSymbolRegistry();
const symbols = new Map<string, DiagramSymbolDefinition>();
for (const symbol of createDiagramLibraries().flatMap((library) => library.symbols)) {
  registry.register(symbol);
  symbols.set(symbol.id, symbol);
}
const imported = importDiagramSymbolSvg(
  '<svg viewBox="0 0 80 80"><path d="M40 4 L50 30 L78 30 L55 48 L64 76 L40 59 L16 76 L25 48 L2 30 L30 30 Z" fill="nodeFill" stroke="currentColor" stroke-width="2"/></svg>',
  { id: 'app.star', name: 'Star' },
);
if (imported.ok) {
  registry.register(imported.value);
  symbols.set(imported.value.id, imported.value);
}

const place = (id: string, symbolId: string, x: number, y: number, title: string) =>
  createDiagramSymbolNode(symbols.get(symbolId) as DiagramSymbolDefinition, {
    id,
    pageId: 'page',
    layerId: 'layer',
    bounds: {
      x,
      y,
      width: (symbols.get(symbolId) as DiagramSymbolDefinition).width,
      height: (symbols.get(symbolId) as DiagramSymbolDefinition).height,
    },
    data: { title },
    labels: symbolId.startsWith('tectra.flowchart')
      ? [{ id: `${id}-label`, text: title, position: { x: 0, y: 0 }, layout: 'centered-inside' }]
      : [],
  });

@Component({
  selector: 'diagram-symbols-example',
  imports: [TxDiagram, TxDiagramViewport],
  template: `
    <tx-diagram [value]="plant" [symbols]="registry">
      <tx-diagram-viewport label="Symbols from the libraries" autoFit class="canvas" />
    </tx-diagram>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    .canvas {
      height: 26rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DiagramSymbolsExample {
  readonly registry = registry;
  readonly plant: DiagramModelInput = {
    nodes: [
      place('start', 'tectra.flowchart.terminator', 0, 0, 'Start'),
      place('check', 'tectra.flowchart.decision', 180, 0, 'Check'),
      place('db', 'tectra.flowchart.database', 360, 0, 'Database'),
      place('server', 'tectra.network.server', 0, 140, 'Server'),
      place('cloud', 'tectra.network.cloud', 120, 140, 'Cloud'),
      place('firewall', 'tectra.network.firewall', 240, 140, 'Firewall'),
      place('and', 'tectra.electrical.and', 380, 150, 'AND gate'),
      place('resistor', 'tectra.electrical.resistor', 380, 220, 'Resistor'),
      place('tank', 'tectra.process.tank', 0, 280, 'Tank'),
      place('pump', 'tectra.process.pump', 120, 280, 'Pump'),
      place('valve', 'tectra.process.control-valve', 240, 280, 'Control valve'),
      place('person', 'tectra.workflow.person', 380, 290, 'Person'),
      place('star', 'app.star', 480, 290, 'Imported star'),
    ],
    connectors: [
      {
        id: 'start-check',
        type: 'straight',
        source: { kind: 'node', nodeId: 'start', portId: 'start-right' },
        target: { kind: 'node', nodeId: 'check', portId: 'check-left' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'check-db',
        type: 'straight',
        source: { kind: 'node', nodeId: 'check', portId: 'check-right' },
        target: { kind: 'node', nodeId: 'db', portId: 'db-left' },
        targetDecorator: { kind: 'arrow', size: 8 },
      },
      {
        id: 'tank-pump',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'tank', portId: 'tank-right' },
        target: { kind: 'node', nodeId: 'pump', portId: 'pump-left' },
      },
      {
        id: 'pump-valve',
        type: 'orthogonal',
        source: { kind: 'node', nodeId: 'pump', portId: 'pump-right' },
        target: { kind: 'node', nodeId: 'valve', portId: 'valve-in' },
      },
    ],
  };
}
