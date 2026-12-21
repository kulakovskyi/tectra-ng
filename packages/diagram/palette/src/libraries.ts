import type { DiagramSymbolDefinition, DiagramSymbolGraphic, DiagramSymbolPaint, DiagramSymbolPort } from '@tectra-ng/diagram/model';

/** A named set of symbols for a palette. */
export interface DiagramSymbolLibrary {
  /** Library id. */
  readonly id: string;
  /** Name shown as a palette category. */
  readonly name: string;
  /** Symbols in palette order. */
  readonly symbols: readonly DiagramSymbolDefinition[];
}

const BODY: DiagramSymbolPaint = { fill: 'nodeFill', stroke: 'currentColor', strokeWidth: 2 };
const LINE: DiagramSymbolPaint = { fill: 'none', stroke: 'currentColor', strokeWidth: 2 };
const INK: DiagramSymbolPaint = { fill: 'currentColor', stroke: 'none' };
const THIN: DiagramSymbolPaint = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 };

const path = (d: string, paint: DiagramSymbolPaint = BODY): DiagramSymbolGraphic => ({ kind: 'path', d, ...paint });
const rect = (x: number, y: number, width: number, height: number, radius?: number, paint: DiagramSymbolPaint = BODY): DiagramSymbolGraphic => ({
  kind: 'rect',
  x,
  y,
  width,
  height,
  ...(radius ? { radius } : {}),
  ...paint,
});
const ellipse = (cx: number, cy: number, rx: number, ry: number, paint: DiagramSymbolPaint = BODY): DiagramSymbolGraphic => ({ kind: 'ellipse', cx, cy, rx, ry, ...paint });

function sides(width: number, height: number): DiagramSymbolPort[] {
  return [
    { key: 'top', position: { x: width / 2, y: 0 } },
    { key: 'right', position: { x: width, y: height / 2 } },
    { key: 'bottom', position: { x: width / 2, y: height } },
    { key: 'left', position: { x: 0, y: height / 2 } },
  ];
}

function ends(width: number, height: number): DiagramSymbolPort[] {
  return [
    { key: 'in', position: { x: 0, y: height / 2 }, direction: 'input' },
    { key: 'out', position: { x: width, y: height / 2 }, direction: 'output' },
  ];
}

function symbol(library: string, key: string, name: string, width: number, height: number, graphics: DiagramSymbolGraphic[], extra: Partial<DiagramSymbolDefinition> = {}): DiagramSymbolDefinition {
  return { id: `tectra.${library}.${key}`, name, category: library, width, height, graphics, ports: sides(width, height), ...extra };
}

/** Basic shapes: rectangle, rounded rectangle, ellipse, diamond, triangle, hexagon, parallelogram and cylinder. */
export function createDiagramBasicLibrary(): DiagramSymbolLibrary {
  const b = (key: string, name: string, graphics: DiagramSymbolGraphic[], extra: Partial<DiagramSymbolDefinition> = {}) => symbol('basic', key, name, 100, 70, graphics, { keywords: ['shape', 'basic'], ...extra });
  return {
    id: 'tectra.basic',
    name: 'Basic shapes',
    symbols: [
      b('rectangle', 'Rectangle', [rect(1, 1, 98, 68)]),
      b('rounded', 'Rounded rectangle', [rect(1, 1, 98, 68, 12)]),
      b('ellipse', 'Ellipse', [ellipse(50, 35, 49, 34)], { boundary: 'ellipse' }),
      b('diamond', 'Diamond', [path('M50 1 L99 35 L50 69 L1 35 Z')], { boundary: 'diamond' }),
      b('triangle', 'Triangle', [path('M50 1 L99 69 L1 69 Z')]),
      b('hexagon', 'Hexagon', [path('M22 1 L78 1 L99 35 L78 69 L22 69 L1 35 Z')]),
      b('parallelogram', 'Parallelogram', [path('M22 1 L99 1 L78 69 L1 69 Z')]),
      b('cylinder', 'Cylinder', [path('M1 12 C1 -3 99 -3 99 12 L99 58 C99 73 1 73 1 58 Z'), path('M1 12 C1 27 99 27 99 12', LINE)]),
    ],
  };
}

/** Flowchart: process, decision, start or end, data, document, multiple documents, predefined process, database, manual input, manual operation, delay, on-page connector. */
export function createDiagramFlowchartLibrary(): DiagramSymbolLibrary {
  const f = (key: string, name: string, graphics: DiagramSymbolGraphic[], extra: Partial<DiagramSymbolDefinition> = {}) => symbol('flowchart', key, name, 120, 72, graphics, { keywords: ['flowchart'], ...extra });
  return {
    id: 'tectra.flowchart',
    name: 'Flowchart',
    symbols: [
      f('process', 'Process', [rect(1, 1, 118, 70)], { keywords: ['flowchart', 'step', 'action'] }),
      f('decision', 'Decision', [path('M60 1 L119 36 L60 71 L1 36 Z')], { boundary: 'diamond', keywords: ['flowchart', 'condition', 'if', 'branch'] }),
      f('terminator', 'Start or end', [rect(1, 1, 118, 70, 35)], { keywords: ['flowchart', 'start', 'end', 'terminator'] }),
      f('data', 'Data input or output', [path('M22 1 L119 1 L98 71 L1 71 Z')], { keywords: ['flowchart', 'input', 'output', 'io'] }),
      f('document', 'Document', [path('M1 1 L119 1 L119 58 C92 46 74 72 46 66 C28 62 14 56 1 61 Z')], { keywords: ['flowchart', 'report', 'paper'] }),
      f('documents', 'Multiple documents', [
        path('M13 1 L119 1 L119 46 C99 38 87 56 66 52 C50 49 34 46 13 49 Z'),
        path('M7 7 L113 7 L113 52 C93 44 81 62 60 58 C44 55 28 52 7 55 Z'),
        path('M1 13 L107 13 L107 58 C87 50 75 70 54 65 C38 62 22 58 1 61 Z'),
      ], { keywords: ['flowchart', 'reports', 'papers'] }),
      f('predefined', 'Predefined process', [rect(1, 1, 118, 70), path('M14 1 L14 71 M106 1 L106 71', LINE)], { keywords: ['flowchart', 'subroutine', 'function'] }),
      f('database', 'Database', [path('M1 12 C1 -3 119 -3 119 12 L119 60 C119 75 1 75 1 60 Z'), path('M1 12 C1 27 119 27 119 12', LINE)], { keywords: ['flowchart', 'storage', 'db', 'data'] }),
      f('manual-input', 'Manual input', [path('M1 22 L119 1 L119 71 L1 71 Z')], { keywords: ['flowchart', 'typing', 'entry'] }),
      f('manual-operation', 'Manual operation', [path('M1 1 L119 1 L98 71 L22 71 Z')], { keywords: ['flowchart', 'handwork'] }),
      f('delay', 'Delay', [path('M1 1 L80 1 C104 1 119 18 119 36 C119 54 104 71 80 71 L1 71 Z')], { keywords: ['flowchart', 'wait', 'pause'] }),
      symbol('flowchart', 'connector', 'On-page connector', 72, 72, [ellipse(36, 36, 35, 35)], { boundary: 'ellipse', keywords: ['flowchart', 'jump', 'reference'] }),
    ],
  };
}

/** Network and infrastructure: server, router, switch, firewall, cloud, workstation, storage array, load balancer. */
export function createDiagramNetworkLibrary(): DiagramSymbolLibrary {
  const n = (key: string, name: string, graphics: DiagramSymbolGraphic[], keywords: string[]) => symbol('network', key, name, 80, 80, graphics, { keywords: ['network', ...keywords] });
  return {
    id: 'tectra.network',
    name: 'Network and infrastructure',
    symbols: [
      n('server', 'Server', [rect(16, 2, 48, 76, 4), path('M24 18 L56 18 M24 30 L56 30 M24 42 L56 42', LINE), ellipse(28, 64, 3, 3, INK), ellipse(40, 64, 3, 3, INK)], ['host', 'machine', 'rack']),
      n('router', 'Router', [path('M4 34 C4 22 76 22 76 34 L76 50 C76 62 4 62 4 50 Z'), path('M4 34 C4 46 76 46 76 34', LINE), path('M12 34 L30 34 M26 31 L30 34 L26 37 M68 34 L50 34 M54 31 L50 34 L54 37 M40 31 L40 24 M37 26.5 L40 24 L43 26.5 M40 37 L40 44 M37 41.5 L40 44 L43 41.5', THIN)], ['gateway', 'route']),
      n('switch', 'Network switch', [rect(2, 26, 76, 28, 4), path('M14 35 L54 35 M46 31 L54 35 L46 39 M66 45 L26 45 M34 41 L26 45 L34 49', LINE)], ['hub', 'lan']),
      n('firewall', 'Firewall', [rect(4, 10, 72, 60, 2), path('M4 25 L76 25 M4 40 L76 40 M4 55 L76 55 M28 10 L28 25 M52 10 L52 25 M16 25 L16 40 M40 25 L40 40 M64 25 L64 40 M28 40 L28 55 M52 40 L52 55 M16 55 L16 70 M40 55 L40 70 M64 55 L64 70', LINE)], ['security', 'wall', 'filter']),
      n('cloud', 'Cloud service', [path('M20 62 C6 62 2 46 14 40 C10 26 28 18 36 26 C42 12 64 14 64 30 C78 30 80 50 70 56 C70 62 64 62 60 62 Z')], ['internet', 'saas', 'hosting']),
      n('workstation', 'Workstation', [rect(6, 8, 68, 46, 4), rect(12, 14, 56, 34, 1, { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }), path('M32 54 L28 68 L52 68 L48 54 M20 72 L60 72', LINE)], ['computer', 'desktop', 'pc']),
      n('storage', 'Storage array', [rect(8, 8, 64, 20, 3), rect(8, 30, 64, 20, 3), rect(8, 52, 64, 20, 3), ellipse(62, 18, 3, 3, INK), ellipse(62, 40, 3, 3, INK), ellipse(62, 62, 3, 3, INK)], ['disk', 'san', 'nas']),
      n('balancer', 'Load balancer', [ellipse(40, 40, 36, 36), path('M16 40 L34 40 M34 40 L60 24 M34 40 L60 40 M34 40 L60 56 M51.9 24.3 L60 24 L56.1 31.1 M53 36 L60 40 L53 44 M51.9 55.7 L60 56 L56.1 48.9', LINE)], ['balance', 'proxy', 'traffic']),
    ].map((definition) => (definition.id === 'tectra.network.balancer' ? { ...definition, boundary: 'ellipse' as const } : definition)),
  };
}

/** Logic and electrical: AND, OR, NOT, XOR gates, resistor, capacitor, inductor, diode, open switch and ground. */
export function createDiagramElectricalLibrary(): DiagramSymbolLibrary {
  const gate = (key: string, name: string, graphics: DiagramSymbolGraphic[]) =>
    symbol('electrical', key, name, 80, 48, graphics, {
      keywords: ['logic', 'gate', 'electrical'],
      ports: [
        { key: 'a', position: { x: 0, y: 14 }, direction: 'input' },
        { key: 'b', position: { x: 0, y: 34 }, direction: 'input' },
        { key: 'out', position: { x: 80, y: 24 }, direction: 'output' },
      ],
    });
  const part = (key: string, name: string, graphics: DiagramSymbolGraphic[], keywords: string[]) => symbol('electrical', key, name, 80, 48, graphics, { keywords: ['electrical', ...keywords], ports: ends(80, 48) });
  return {
    id: 'tectra.electrical',
    name: 'Logic and electrical',
    symbols: [
      gate('and', 'AND gate', [path('M16 4 L42 4 C60 4 66 16 66 24 C66 32 60 44 42 44 L16 44 Z'), path('M0 14 L16 14 M0 34 L16 34 M66 24 L80 24', LINE)]),
      gate('or', 'OR gate', [path('M14 4 C34 4 54 8 68 24 C54 40 34 44 14 44 C22 32 22 16 14 4 Z'), path('M0 14 L19 14 M0 34 L19 34 M68 24 L80 24', LINE)]),
      {
        ...gate('not', 'NOT gate', [path('M16 6 L60 24 L16 42 Z'), ellipse(65, 24, 5, 5), path('M0 24 L16 24 M70 24 L80 24', LINE)]),
        ports: ends(80, 48),
      },
      gate('xor', 'XOR gate', [path('M20 4 C38 4 56 8 70 24 C56 40 38 44 20 44 C28 32 28 16 20 4 Z'), path('M12 4 C20 16 20 32 12 44', LINE), path('M0 14 L17 14 M0 34 L17 34 M70 24 L80 24', LINE)]),
      part('resistor', 'Resistor', [path('M0 24 L16 24 L20 14 L28 34 L36 14 L44 34 L52 14 L60 34 L64 24 L80 24', LINE)], ['resistance', 'ohm']),
      part('capacitor', 'Capacitor', [path('M0 24 L36 24 M44 24 L80 24 M36 8 L36 40 M44 8 L44 40', LINE)], ['capacitance', 'condenser']),
      part('inductor', 'Inductor', [path('M0 24 L12 24 C12 10 26 10 26 24 C26 10 40 10 40 24 C40 10 54 10 54 24 C54 10 68 10 68 24 L80 24', LINE)], ['coil', 'inductance']),
      part('diode', 'Diode', [path('M0 24 L28 24 M52 24 L80 24 M52 8 L52 40', LINE), path('M28 8 L52 24 L28 40 Z')], ['rectifier', 'led']),
      part('switch', 'Open switch', [path('M0 30 L22 30 M58 30 L80 30 M26 30 L52 12', LINE), ellipse(24, 30, 3, 3), ellipse(56, 30, 3, 3)], ['contact', 'breaker']),
      symbol('electrical', 'ground', 'Ground', 80, 48, [path('M40 0 L40 20 M18 20 L62 20 M26 30 L54 30 M34 40 L46 40', LINE)], { keywords: ['electrical', 'earth'], ports: [{ key: 'top', position: { x: 40, y: 0 } }] }),
    ],
  };
}

/** P&ID process: tank, pump, manual valve, control valve, heat exchanger, filter, instrument and mixer. */
export function createDiagramProcessLibrary(): DiagramSymbolLibrary {
  const p = (key: string, name: string, graphics: DiagramSymbolGraphic[], keywords: string[], extra: Partial<DiagramSymbolDefinition> = {}) => symbol('process', key, name, 80, 80, graphics, { keywords: ['process', 'pid', ...keywords], ...extra });
  const valve = (key: string, name: string, top: DiagramSymbolGraphic[], keywords: string[]) =>
    p(key, name, [path('M8 28 L8 60 L40 44 Z'), path('M72 28 L72 60 L40 44 Z'), ...top], keywords, { ports: [{ key: 'in', position: { x: 8, y: 44 }, direction: 'input' }, { key: 'out', position: { x: 72, y: 44 }, direction: 'output' }] });
  return {
    id: 'tectra.process',
    name: 'P&ID process',
    symbols: [
      p('tank', 'Tank', [path('M16 16 C16 2 64 2 64 16 L64 64 C64 78 16 78 16 64 Z')], ['vessel', 'drum']),
      p('pump', 'Pump', [ellipse(40, 44, 28, 28), path('M40 16 L76 16 L76 28', LINE), path('M28 58 L40 30 L52 58 Z', LINE)], ['centrifugal', 'compressor'], { boundary: 'ellipse' }),
      valve('valve', 'Manual valve', [path('M40 44 L40 18 M30 18 L50 18', LINE)], ['gate', 'hand']),
      valve('control-valve', 'Control valve', [path('M40 44 L40 22', LINE), path('M26 22 C26 6 54 6 54 22 Z')], ['actuator', 'regulator']),
      p('exchanger', 'Heat exchanger', [ellipse(40, 40, 36, 36), path('M4 40 L20 40 L28 22 L40 58 L52 22 L60 40 L76 40', LINE)], ['cooler', 'heater'], { boundary: 'ellipse' }),
      p('filter', 'Filter', [rect(12, 6, 56, 68, 3), path('M12 6 L68 74', { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeDash: [6, 4] })], ['strainer', 'separator']),
      p('instrument', 'Instrument', [ellipse(40, 40, 26, 26), path('M14 40 L66 40', LINE)], ['gauge', 'sensor', 'indicator'], { boundary: 'ellipse' }),
      p('mixer', 'Mixer', [path('M12 20 L68 20 L68 68 C68 76 12 76 12 68 Z'), path('M40 2 L40 54 M26 54 L54 54 M26 46 L26 62 M54 46 L54 62', LINE)], ['agitator', 'blender']),
    ],
  };
}

/** Workflow: task, approval, message, timer, person and service task. */
export function createDiagramWorkflowLibrary(): DiagramSymbolLibrary {
  const w = (key: string, name: string, graphics: DiagramSymbolGraphic[], keywords: string[]) => symbol('workflow', key, name, 120, 72, graphics, { keywords: ['workflow', ...keywords] });
  return {
    id: 'tectra.workflow',
    name: 'Workflow',
    symbols: [
      w('task', 'Task', [rect(1, 1, 118, 70, 10)], ['activity', 'step']),
      w('approval', 'Approval', [rect(1, 1, 118, 70, 10), path('M46 38 L56 48 L76 26', { fill: 'none', stroke: 'currentColor', strokeWidth: 3 })], ['review', 'sign off', 'check']),
      w('message', 'Message', [rect(1, 1, 118, 70, 4), path('M1 3 L60 42 L119 3', LINE)], ['mail', 'email', 'notify']),
      symbol('workflow', 'timer', 'Timer', 72, 72, [ellipse(36, 36, 35, 35), ellipse(36, 36, 27, 27, { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }), path('M36 16 L36 36 L50 44', LINE)], { boundary: 'ellipse', keywords: ['workflow', 'wait', 'clock', 'schedule'] }),
      symbol('workflow', 'person', 'Person', 72, 72, [ellipse(36, 22, 14, 14), path('M8 70 C8 50 20 40 36 40 C52 40 64 50 64 70 Z')], { keywords: ['workflow', 'user', 'actor', 'role'] }),
      w('service', 'Service task', [
        rect(1, 1, 118, 70, 10),
        ellipse(22, 20, 7, 7, { fill: 'none', stroke: 'currentColor', strokeWidth: 2 }),
        path('M22 8 L22 11 M22 29 L22 32 M10 20 L13 20 M31 20 L34 20 M14 12 L16 14 M28 26 L30 28 M30 12 L28 14 M16 26 L14 28', LINE),
      ], ['automation', 'system', 'gear']),
    ],
  };
}

/** Every built-in library in palette order. */
export function createDiagramLibraries(): DiagramSymbolLibrary[] {
  return [createDiagramBasicLibrary(), createDiagramFlowchartLibrary(), createDiagramNetworkLibrary(), createDiagramElectricalLibrary(), createDiagramProcessLibrary(), createDiagramWorkflowLibrary()];
}
