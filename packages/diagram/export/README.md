# Diagram export

`@tectra-ng/diagram/export` — SVG, PNG, JPEG and print of a diagram. Two sources: a **capture** of what the canvas renders (node templates, nested SVG, CSS, fonts and images, in light or dark) and a **detached** export of the model that needs no DOM and runs on the server. There is no PDF writer: print to PDF from the browser dialog.

```ts
import { TxDiagramOutput, captureDiagramViewport, exportDiagramSvg, renderDiagramRaster } from '@tectra-ng/diagram/export';
```


## Headless export

`captureDiagramViewport` needs a browser. On a server, open a page of your app that keeps the diagram mounted at a real size in Playwright, call a function of that page that runs the capture and returns `result.value.svg`, and write the file. `exportDiagramSvg` needs no browser at all.

## Inputs — tx-diagram-output
| Name | Description |
|---|---|
| for | The diagram; the `tx-diagram` it sits in by default |
| filename | File name without extension, `diagram` by default |
| baseOptions | Options of every export: `padding`, `background`, `theme`, `symbols`, `adapters`, `fonts` |
| source | `rendered` captures the canvas (the page or the selection); `detached` draws from the model. Every page is always detached |
| adapters | Drawing of node types with their own templates, for detached exports |
| formats | Formats offered: `svg`, `png`, `jpeg`, `print` |
| format | Two-way: the chosen format |
| scope | Two-way: `page`, `selection` or `all` |
| colorScheme | Two-way: `light`, `dark`, or `undefined` to follow the app |
| scale | Two-way: output pixels per world unit of PNG and JPEG, 2 by default |
| paper | Two-way: `a4`, `a4-landscape`, `letter` or `letter-landscape` |

## Outputs — tx-diagram-output
| Name | Description |
|---|---|
| exported | A file was produced and downloaded: `{ filename, blob }` |

## Methods — tx-diagram-output
| Name | Description |
|---|---|
| run() | Exports with the current choice: downloads the file, or prepares the sheets and opens the print dialog |
| create(signal?) | Makes the SVG documents of the current choice without saving them |
| cancel() | Stops an export that is being prepared and closes a prepared print |
| appTheme(scheme?) | The canvas colours as a portable theme, read from its CSS variables |
| busy | Signal: an export is being prepared |
| status | Signal: the last message |
| diagnostics | Signal: problems of the last export |

## Functions
| Name | Description |
|---|---|
| createDiagramExportScene(model, options?) | A portable scene of drawing instructions per page, without a DOM; custom node types need `adapters`, nothing is silently dropped |
| serializeDiagramSvg(scene, limits?) | One SVG document per page of a scene |
| exportDiagramSvg(model, options?, limits?) | Both steps, with images resolved through `resourceProvider` |
| captureDiagramViewport(viewport, options?) | Captures what a viewport renders as SVG with a `foreignObject`: styles computed in an isolated frame (light or dark), fonts and images embedded, selection and editing chrome left out |
| createDiagramRasterPlan(document, options) | Checks raster options against the limits and plans tiles, without a browser |
| renderDiagramRaster(document, options, consumer?, document?) | PNG or JPEG of an SVG document; `tiles` mode waits for `consumer` before the next tile; an empty render fails with `raster-blank` |
| isBlankDiagramCanvas(canvas) | Whether every sampled pixel of a canvas is the same |
| createDiagramPrintPlan(documents, options?) | Sheets on paper: `fit` (one sheet per page) or `actual` (tiles at `scale` CSS pixels per world unit), up to 256 sheets |
| prepareDiagramPrintDocument(plan, document?, onState?) | The sheets in an invisible frame with `@page` size and margins; `print()` opens the dialog from a user action, `close()` removes the frame |

## Constants
| Name | Description |
|---|---|
| DIAGRAM_EXPORT_LIGHT_THEME | Built-in theme of detached exports in light mode |
| DIAGRAM_EXPORT_DARK_THEME | Built-in theme of detached exports in dark mode |
| DIAGRAM_EXPORT_BUILT_IN_TYPES | Node types drawn without an adapter |
| DIAGRAM_PAPER_A4 | A4 paper, 210 × 297 mm |
| DIAGRAM_PAPER_LETTER | US Letter paper, 215.9 × 279.4 mm |

## Accessibility

`tx-diagram-output` is made of labelled kit fields and buttons, and reports progress and errors through a polite `status` region. An export never changes the canvas, its selection or its history.
