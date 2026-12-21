import type { DiagramBounds, DiagramNode, DiagramPoint } from './model.types';

/** Sizes of compartment layout in node-local units. */
export const DIAGRAM_COMPARTMENT_LAYOUT = Object.freeze({ title: 28, subtitle: 16, row: 24, padding: 4 });

/** A laid-out compartment of a node. */
export interface DiagramCompartmentBox {
  /** Compartment id. */
  readonly id: string;
  /** Heading area, or `null` without a title. */
  readonly header: DiagramBounds | null;
  /** Rows in order; empty when collapsed. */
  readonly rows: readonly { readonly id: string; readonly bounds: DiagramBounds }[];
  /** The whole compartment. */
  readonly bounds: DiagramBounds;
}

/** Layout of the compartments of a node. */
export interface DiagramCompartmentLayout {
  /** Compartments top to bottom. */
  readonly compartments: readonly DiagramCompartmentBox[];
  /** Height the compartments need. */
  readonly height: number;
  /** Node-local positions of row ports. */
  readonly ports: ReadonlyMap<string, DiagramPoint>;
}

/** Lays out the compartments of a node in its width: headings, rows and the positions of row ports at either end. */
export function diagramCompartmentLayout(node: Pick<DiagramNode, 'compartments' | 'bounds'>): DiagramCompartmentLayout {
  const { title, subtitle, row, padding } = DIAGRAM_COMPARTMENT_LAYOUT;
  const width = node.bounds.width;
  const ports = new Map<string, DiagramPoint>();
  const compartments: DiagramCompartmentBox[] = [];
  let y = 0;
  for (const compartment of node.compartments ?? []) {
    const top = y;
    let header: DiagramBounds | null = null;
    if (compartment.title !== undefined) {
      const height = title + (compartment.subtitle ? subtitle : 0);
      header = { x: 0, y, width, height };
      y += height;
    }
    const rows: { id: string; bounds: DiagramBounds }[] = [];
    if (compartment.collapsed) {
      const middle = header ? header.y + header.height / 2 : y + row / 2;
      for (const entry of compartment.rows) {
        if (entry.leftPortId) {
          ports.set(entry.leftPortId, { x: 0, y: middle });
        }
        if (entry.rightPortId) {
          ports.set(entry.rightPortId, { x: width, y: middle });
        }
      }
      if (!header) {
        y += row;
      }
    } else {
      y += compartment.rows.length > 0 ? padding : 0;
      for (const entry of compartment.rows) {
        const bounds = { x: 0, y, width, height: row };
        rows.push({ id: entry.id, bounds });
        if (entry.leftPortId) {
          ports.set(entry.leftPortId, { x: 0, y: y + row / 2 });
        }
        if (entry.rightPortId) {
          ports.set(entry.rightPortId, { x: width, y: y + row / 2 });
        }
        y += row;
      }
      y += compartment.rows.length > 0 ? padding : 0;
    }
    if (!header && compartment.rows.length === 0 && !compartment.collapsed) {
      y += row / 2;
    }
    compartments.push({ id: compartment.id, header, rows, bounds: { x: 0, y: top, width, height: y - top } });
  }
  return { compartments, height: y, ports };
}
