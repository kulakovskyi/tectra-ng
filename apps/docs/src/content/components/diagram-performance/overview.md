---
category: Diagram
source: packages/diagram
package: @tectra-ng/diagram
import: TxDiagramViewport
examples: thousand, ten-thousand
---
# Diagram performance

How large diagrams stay fast: the model and the scene keep every record, while the canvas mounts views only for what is near the visible area and draws the rest as one light SVG.

- **Budgets.** At most 160 node views and 300 connector views (`virtualization` on `tx-diagram-viewport`); 160 canvas pixels around the visible area are mounted ahead, and a view is dropped only 96 pixels further out, so panning does not churn.
- **Overview.** Below 35% zoom only the selected, focused, hovered and edited items get views; everything else is drawn by two SVG paths.
- **Scene.** An R-tree answers what is near the visible area; edits update only the records they touch, and obstacle routing reuses routes far from a change.
- **Routing budgets.** A route searches at most 16,000 states among the 160 nearest obstacles; a failed search keeps the straight path and says why.
- **Measured** on a MacBook (Apple silicon, Chrome, built docs, December 2026): building the 1,000-node page takes about 120 ms; zooming and panning both demos keep every frame at 16.7 ms (60 fps, p95 16.7 ms, slowest frame 16.8 ms while panning 10,000 nodes at 100%); the JavaScript heap stays near 45 MB with both demos open; revealing node 9876 mounts 42 node and 75 connector views.
