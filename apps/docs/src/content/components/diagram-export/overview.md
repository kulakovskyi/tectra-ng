---
category: Diagram
source: packages/diagram/export
package: @tectra-ng/diagram/export
import: TxDiagramOutput
examples: export-panel, detached-svg, raster, print
---
# Diagram export

SVG, PNG, JPEG and print of a diagram — from what the canvas shows or from the model alone.

- **Capture** — `captureDiagramViewport` turns the rendered canvas, your templates included, into SVG, light or dark.
- **Detached** — `exportDiagramSvg` draws from the model without a DOM, so it runs on the server too.
- **Raster and print** — PNG or JPEG at any scale, print on A4 or Letter; a blank render fails instead of saving an empty file.

Part of `@tectra-ng/diagram`.
