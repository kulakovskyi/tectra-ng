---
category: Diagram
source: packages/diagram/export
package: @tectra-ng/diagram/export
import: TxDiagramOutput
examples: export-panel, detached-svg, raster, print
---
# Diagram export

SVG, PNG, JPEG and print of a diagram.

- **Capture** (`captureDiagramViewport`) reads what the canvas renders — node templates, nested SVG, CSS, fonts and images — and writes it into SVG with a `foreignObject`. Styles are computed again in an isolated frame, so the export can be light or dark whatever the page shows, and the live canvas, selection and history are not touched. Selection, hover and editing chrome are left out.
- **Detached** (`exportDiagramSvg`) draws from the model alone: no DOM, so it also runs on the server. Built-in shapes, symbols, labels and connectors are drawn from a portable theme; node types with their own templates need an adapter, and nothing is silently dropped.
- **Raster and print** take either kind of SVG: PNG or JPEG at a scale, in tiles if the image is large, and checked so that a blank render fails instead of saving an empty file; print lays pages on A4, Letter or your own paper, fitted or at actual size.

## Headless export

The rendered capture needs a browser. To export on a server, open a page of your app that shows the diagram (kept mounted with a real size) in Playwright and call the export there:

```ts
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto('http://localhost:4200/export/plan-42');
  const svg = await page.evaluate(() => (window as unknown as { exportDiagram: () => Promise<string> }).exportDiagram());
  await writeFile('plan-42.svg', svg);
} finally {
  await browser.close();
}
```

Where the page defines `window.exportDiagram = async () => { const result = await captureDiagramViewport(viewport); if (!result.ok) throw new Error(result.diagnostics[0].message); return result.value.svg; }`. Check every saved image: raster output of some browsers can come back transparent, which `renderDiagramRaster` reports as `raster-blank`.

Part of `@tectra-ng/diagram` (`npm install @tectra-ng/diagram`) — its own package, `tectra-ng` does not include it yet.
