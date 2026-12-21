# Diagram palette

`@tectra-ng/diagram/palette` — symbol libraries with our own artwork (basic shapes, flowchart, network, logic and electrical, P&ID process, workflow) and the palette that places symbols and saved fragments on a diagram.

```ts
import { TxDiagramPalette, createDiagramLibraries, createDiagramLibraryPalette, registerDiagramPaletteSymbols } from '@tectra-ng/diagram/palette';
```

## Inputs — tx-diagram-palette
| Name | Description |
|---|---|
| for | The diagram items are placed into |
| palette | The palette: items and the symbol definitions they need (`createDiagramLibraryPalette`, `parseDiagramPalette`) |
| label | Accessible name of the palette |

## Methods — tx-diagram-palette
| Name | Description |
|---|---|
| insert(item, at?) | Places an item in the middle of the visible area or at a world point; returns whether it was placed |
| search(text) | Sets the search text |
| filter(category) | Shows one category, or every one with `''` |

## Functions
| Name | Description |
|---|---|
| createDiagramLibraries() | Every built-in symbol library (`@tectra-ng/diagram/palette`): basic shapes, flowchart, network, logic and electrical, P&ID process, workflow |
| createDiagramBasicLibrary() / createDiagramFlowchartLibrary() / createDiagramNetworkLibrary() / createDiagramElectricalLibrary() / createDiagramProcessLibrary() / createDiagramWorkflowLibrary() | One library each; symbol ids are `tectra.<library>.<name>` |
| createDiagramLibraryPalette(libraries) | A palette with one item per symbol, the library name as its category |
| registerDiagramPaletteSymbols(registry, palette) | Registers the symbols of a palette; returns the function that removes them |
| queryDiagramPalette(palette, query?, category?, offset?) | Every word of the query in names, categories, descriptions and keywords; 64 items per page |
| captureDiagramPaletteItem(model, scene, ids, meta) | Saves a selection as a palette item |
| planDiagramPaletteInsert(model, scene, palette, item, registry, target) | The commands that place an item at a world point; a symbol missing from the registry is embedded in the node |
| diagramPaletteSymbol(palette, item, registry) | The symbol of an item, from the registry or the palette |
| diagramPaletteItemText(item) | Clipboard text of a fragment item |
| serializeDiagramPalette(palette) / parseDiagramPalette(text) | Palette text (`tectra.diagram.palette` version 1, 512 items, 256 definitions) and back |

## Constants
| Name | Description |
|---|---|
| DIAGRAM_PALETTE_LIMITS | `{ textLength: 8000000, items: 512, definitions: 256, pageSize: 64, queryLength: 256 }` |
| DIAGRAM_PALETTE_FORMAT | `tectra.diagram.palette`, the format tag of palette text |

## Accessibility

In `tx-diagram-palette` a click or Enter places an item in the middle of the view, so nothing needs a drag; dragging places it where you drop it. The search field is labelled and the number of matches is announced politely.
