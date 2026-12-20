# @tectra-ng/diagram

A diagram editor for Angular, built into tectra: a canvas of nodes with your own templates, ports and connectors with obstacle routing, editing with undo, containers, pages, layers and swimlanes, a palette of symbols, layouts, SVG / PNG / print output and ER, UML, sequence, BPMN and activity notations. No dependencies, rendered on the server, themed by the tectra design tokens.

```bash
npm install @tectra-ng/diagram
```

Its own package — `tectra-ng` does not include it yet. It is built in stages (see the roadmap); the entry points below exist today, the rest arrive with their stage.

| Entry point | What it holds |
|---|---|
| `@tectra-ng/diagram/model` | the document and its store without Angular: records, validation, transactions, undo and redo, controlled proposals, save checkpoints, JSON with migrations |
| `@tectra-ng/diagram` | the canvas (stage 15.3) |

```ts
import { createDiagramStore } from '@tectra-ng/diagram/model';
```
