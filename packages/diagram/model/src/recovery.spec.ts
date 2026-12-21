import type { DiagramModel } from './model.types';
import { createDiagramModel } from './normalize';
import { inspectDiagramRecovery } from './recovery';

function model(): DiagramModel {
  const result = createDiagramModel({
    extensions: { audit: {} },
    pages: [{ id: 'p', name: 'P', extensions: { pageApp: 1 } }],
    layers: [{ id: 'l', pageId: 'p', name: 'L', extensions: { layerApp: 1 } }],
    nodes: [
      { id: 'card', type: 'card', bounds: { x: 0, y: 0, width: 1, height: 1 }, extensions: { txData: {}, nodeApp: 1 } },
      { id: 'box', type: 'rectangle', bounds: { x: 0, y: 0, width: 1, height: 1 } },
      { id: 'known', type: 'symbol', bounds: { x: 0, y: 0, width: 1, height: 1 }, extensions: { txSymbol: { id: 'flow.process' } } },
      { id: 'embedded', type: 'symbol', bounds: { x: 0, y: 0, width: 1, height: 1 }, extensions: { txSymbol: { id: 'own' }, txEmbeddedSymbol: { id: 'own' } } },
      { id: 'missing', type: 'symbol', bounds: { x: 0, y: 0, width: 1, height: 1 }, extensions: { txSymbol: { id: 'gone' } } },
      { id: 'bare', type: 'symbol', bounds: { x: 0, y: 0, width: 1, height: 1 } },
    ],
    connectors: [{ id: 'c', type: 'straight', source: { kind: 'node', nodeId: 'card' }, target: { kind: 'node', nodeId: 'box' }, extensions: { edgeApp: 1 } }],
  });
  if (!result.ok) {
    throw new Error('fixture');
  }
  return result.value;
}

describe('inspectDiagramRecovery', () => {
  it('checks nothing without availability lists', () => {
    expect(inspectDiagramRecovery(model(), {})).toEqual([]);
  });

  it('lists unknown node types, missing symbols and unknown extensions', () => {
    const issues = inspectDiagramRecovery(model(), { nodeTypes: [], symbols: ['flow.process'], extensions: ['nodeApp'] });
    expect(issues.map((item) => `${item.code} ${item.path}`)).toEqual([
      'unavailable-extension /extensions/audit',
      'unavailable-extension /pages/0/extensions/pageApp',
      'unavailable-extension /layers/0/extensions/layerApp',
      'unavailable-node /nodes/0/type',
      'unavailable-symbol /nodes/4/extensions/txSymbol',
      'unavailable-symbol /nodes/5/extensions/txSymbol',
      'unavailable-extension /connectors/0/extensions/edgeApp',
    ]);
    expect(inspectDiagramRecovery(model(), { nodeTypes: ['card'] })).toEqual([]);
  });
});
