import { ChangeDetectionStrategy, Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DiagramBpmnEditor, createDiagramBpmnModule, readDiagramBpmnElement, readDiagramBpmnFlow } from '@tectra-ng/diagram/bpmn';
import { DiagramEditor, DiagramSceneCache, type DiagramStore, DiagramSwimlanes, createDiagramStore } from '@tectra-ng/diagram/model';
import { TxDiagram, TxDiagramViewport } from '@tectra-ng/diagram';
import { readDiagramBpmnXml, writeDiagramBpmnXml } from './bpmn-xml';
import { TxDiagramBpmnXml } from './bpmn-xml.component';
import { DiagramXmlError, escapeDiagramXml, parseDiagramXml } from './xml';

function process(): DiagramStore {
  const created = createDiagramStore({ nodes: [] }, { notationModules: [createDiagramBpmnModule()] });
  if (!created.ok) {
    throw new Error('store');
  }
  const store = created.value;
  const model = store.getSnapshot();
  const scene = new DiagramSceneCache(store, model.pages[0].id);
  const swimlanes = new DiagramSwimlanes(store, new DiagramEditor(store, () => scene.scene));
  swimlanes.execute({ kind: 'create', pool: { id: 'shop', pageId: model.pages[0].id, layerId: model.layers[0].id, bounds: { x: 0, y: 0, width: 832, height: 300 }, labels: [{ id: 'shop.label', text: 'Shop', position: { x: 0, y: 0 } }], pool: { orientation: 'horizontal', length: 720, lanes: [{ id: 'sales', name: 'Sales', size: 150 }, { id: 'stock', name: 'Stock', size: 150 }] } } });
  swimlanes.execute({ kind: 'create', pool: { id: 'customer', pageId: model.pages[0].id, layerId: model.layers[0].id, bounds: { x: 0, y: 400, width: 832, height: 150 }, pool: { orientation: 'horizontal', length: 720, lanes: [{ id: 'customer-lane', name: '', size: 150 }] } } });
  scene.dispose();
  const editor = new DiagramBpmnEditor(store);
  editor.add({ id: 'start', parentId: 'sales', x: 20, y: 50, data: { kind: 'event', position: 'start', definition: 'message', name: 'Order', interrupting: false } });
  editor.add({ id: 'check', parentId: 'sales', x: 100, y: 30, data: { kind: 'task', task: 'user', name: 'Check', loop: 'standard', compensation: true } });
  editor.addBoundaryEvent('check', { definition: 'timer', name: 'Late', interrupting: false }, 'bottom', 0.5, 'late');
  editor.add({ id: 'ok', parentId: 'sales', x: 260, y: 45, data: { kind: 'gateway', gateway: 'exclusive', name: 'OK?' } });
  editor.add({ id: 'sub', parentId: 'stock', x: 300, y: 10, data: { kind: 'subprocess', name: 'Pack', expanded: true, event: false } });
  editor.add({ id: 'inner', parentId: 'sub', x: 40, y: 50, data: { kind: 'task', task: 'manual', name: 'Box' } });
  editor.add({ id: 'call', parentId: 'stock', x: 100, y: 30, data: { kind: 'call', name: 'Bill', calledElement: 'billing', loop: 'sequential' } });
  editor.add({ id: 'tx', parentId: 'stock', x: 700, y: 30, width: 100, height: 60, data: { kind: 'subprocess', name: 'Pay', transaction: true } });
  editor.add({ id: 'end', parentId: 'sales', x: 600, y: 50, data: { kind: 'event', position: 'end', definition: 'multiple', name: '' } });
  editor.add({ id: 'throw', parentId: 'sales', x: 400, y: 50, data: { kind: 'event', position: 'intermediate', definition: 'signal', name: 'Ping', throwing: true } });
  editor.add({ id: 'wait', parentId: 'customer-lane', x: 200, y: 50, data: { kind: 'event', position: 'intermediate', definition: 'message', name: 'Wait' } });
  editor.add({ id: 'doc', x: 900, y: 0, data: { kind: 'data-object', name: 'Doc', collection: true } });
  editor.add({ id: 'db', x: 900, y: 100, data: { kind: 'data-store', name: 'DB' } });
  editor.add({ id: 'note', x: 900, y: 200, data: { kind: 'annotation', text: 'Remember & check' } });
  editor.add({ id: 'group', x: 880, y: -20, data: { kind: 'group', name: 'Data' } });
  editor.add({ id: '1loose', x: 900, y: 300, data: { kind: 'task', task: 'script', name: 'Loose' } });
  editor.connect({ id: 'f1', sourceId: 'start', targetId: 'check', data: { kind: 'sequence' } });
  editor.connect({ id: 'f2', sourceId: 'check', targetId: 'ok', data: { kind: 'sequence', name: 'go' } });
  editor.connect({ id: 'f3', sourceId: 'ok', targetId: 'throw', data: { kind: 'sequence', condition: 'yes' } });
  editor.connect({ id: 'f4', sourceId: 'ok', targetId: 'end', data: { kind: 'sequence', default: true } });
  editor.connect({ id: 'f5', sourceId: 'call', targetId: 'sub', data: { kind: 'sequence' } });
  editor.connect({ id: 'm1', sourceId: 'throw', targetId: 'wait', data: { kind: 'message', name: 'notify' } });
  editor.connect({ id: 'a1', sourceId: 'note', targetId: '1loose', data: { kind: 'association', directed: true } });
  editor.connect({ id: 'd1', sourceId: '1loose', targetId: 'doc', data: { kind: 'data-association' } });
  editor.connect({ id: 'd2', sourceId: 'db', targetId: '1loose', data: { kind: 'data-association' } });
  return store;
}

describe('XML reader', () => {
  it('reads elements, namespaces, attributes, text, comments and CDATA', () => {
    const root = parseDiagramXml(`<?xml version="1.0"?>\n<!-- hi --><a:root xmlns:a="urn:a" xmlns="urn:d" x='1' a:y="&lt;&#65;&#x42;&amp;"><child>t &quot;q&quot;<![CDATA[<raw>]]></child><b xml:lang="en"/></a:root>`);
    expect(root).toMatchObject({ ns: 'urn:a', name: 'root', attributes: { x: '1', y: '<AB&' } });
    expect(root.children[0]).toMatchObject({ ns: 'urn:d', name: 'child', text: 't "q"<raw>' });
    expect(root.children[1].attributes).toEqual({ lang: 'en' });
    expect(escapeDiagramXml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&apos;&amp;&apos;&lt;/a&gt;');
  });

  it('refuses unsafe or broken documents', () => {
    const broken = [
      '<!DOCTYPE x [<!ENTITY a "b">]><x/>',
      '<x>&custom;</x>',
      '<x>&amp</x>',
      'text<x/>',
      '<x/><y/>',
      '<x><y></x>',
      '<x>',
      '<x',
      '<x a="1" a="2"/>',
      '<x a="1" b/>',
      '<p:x/>',
      '<x>a</x> tail',
      '<x><!-- open</x>',
      '<x><![CDATA[open</x>',
      '<![CDATA[x]]><x/>',
      '<x><?pi x?></x>',
      '<x><!ELEMENT y></x>',
      '<1x/>',
      '<x 1a="b"/>',
    ];
    for (const text of broken) {
      expect(() => parseDiagramXml(text)).toThrow(DiagramXmlError);
    }
    expect(() => parseDiagramXml('<x/>'.padEnd(20, ' '), { bytes: 10 })).toThrow('larger than');
    expect(() => parseDiagramXml('<a><b><c/></b></a>', { depth: 2 })).toThrow('nested deeper');
    expect(() => parseDiagramXml('<x a="1" b="2"/>', { attributes: 1 })).toThrow('more than 1 attributes');
  });
});

const MESSY = `<?xml version="1.0"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:x="urn:other" name="Messy">
  <bpmn:category><bpmn:categoryValue/></bpmn:category>
  <bpmn:collaboration>
    <bpmn:participant/>
    <bpmn:participant id="p2" processRef="proc"/>
    <bpmn:messageFlow/>
  </bpmn:collaboration>
  <bpmn:process id="proc">
    <bpmn:laneSet><bpmn:lane><bpmn:flowNodeRef>t</bpmn:flowNodeRef></bpmn:lane></bpmn:laneSet>
    <x:custom/>
    <bpmn:task id="t" default="s1"><bpmn:multiInstanceLoopCharacteristics/><bpmn:dataInputAssociation/><bpmn:dataOutputAssociation id="out"><bpmn:targetRef>d</bpmn:targetRef></bpmn:dataOutputAssociation></bpmn:task>
    <bpmn:subProcess id="sp"/>
    <bpmn:callActivity id="ca"/>
    <bpmn:dataObjectReference id="d" dataObjectRef="ghost"/>
    <bpmn:textAnnotation id="n"/>
    <bpmn:group id="g"/>
    <bpmn:boundaryEvent attachedToRef="t"/>
    <bpmn:boundaryEvent id="b" attachedToRef="t"/>
    <bpmn:sequenceFlow sourceRef="t" targetRef="sp"/>
    <bpmn:sequenceFlow id="s1" sourceRef="t" targetRef="ca"/>
    <bpmn:association/>
  </bpmn:process>
  <bpmndi:BPMNDiagram><bpmndi:BPMNPlane>
    <bpmndi:BPMNShape bpmnElement="t"><dc:Bounds x="100" y="100" width="120" height="80"/></bpmndi:BPMNShape>
    <bpmndi:BPMNShape bpmnElement="b"><dc:Bounds x="82" y="120" width="36" height="36"/></bpmndi:BPMNShape>
    <bpmndi:BPMNShape bpmnElement="ca"/>
    <bpmndi:BPMNEdge bpmnElement="s1"><di:waypoint x="220" y="140"/><di:waypoint x="260" y="140"/><di:waypoint x="260" y="300"/><di:waypoint x="300" y="300"/></bpmndi:BPMNEdge>
    <bpmndi:BPMNShape/>
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>`;

describe('BPMN XML', () => {
  it('reads documents with missing ids, layout and references', () => {
    const result = readDiagramBpmnXml(MESSY);
    if (!result.ok) {
      throw new Error(result.diagnostics[0].message);
    }
    expect(result.value.counts.pools).toBe(2);
    expect(result.value.model.pages?.[0].name).toBe('Messy');
    const nodes = result.value.model.nodes;
    expect(nodes.find((node) => node.id === 'b')?.attachment?.side).toBe('left');
    expect(nodes.filter((node) => node.type === 'lane')).toHaveLength(2);
    expect(result.value.model.connectors?.find((connector) => connector.id === 's1')?.waypoints).toHaveLength(2);
    expect(result.diagnostics.some((entry) => entry.code === 'missing-reference')).toBe(true);
    const loaded = createDiagramStore(result.value.model, { notationModules: [createDiagramBpmnModule()] });
    expect(loaded.ok ? [] : loaded.diagnostics.map((entry) => `${entry.path} ${entry.message}`)).toEqual([]);
  });

  it('writes a process without pools', () => {
    const created = createDiagramStore({ nodes: [] }, { notationModules: [createDiagramBpmnModule()] });
    if (!created.ok) {
      throw new Error('store');
    }
    const editor = new DiagramBpmnEditor(created.value);
    editor.add({ id: 'a', x: 0, y: 0, data: { kind: 'task', task: 'none', name: '' } });
    editor.add({ id: 'b', x: 200, y: 0, data: { kind: 'event', position: 'start', definition: 'none', name: 'Go' } });
    const { xml } = writeDiagramBpmnXml(created.value.getSnapshot());
    expect(xml).not.toContain('collaboration');
    expect(xml).toContain('bpmnElement="process"');
    expect(xml).toContain('<bpmn:task id="a"></bpmn:task>');
    const empty = createDiagramStore({ pages: [{ id: 'x', name: 'X' }], nodes: [] });
    expect(empty.ok && writeDiagramBpmnXml(empty.value.getSnapshot()).xml).toContain('<bpmn:process id="process"');
    const message = createDiagramStore(
      { nodes: [{ id: 'p', type: 'symbol', bounds: { x: 0, y: 0, width: 10, height: 10 }, extensions: { txNotation: { module: 'bpmn', version: 1, data: { kind: 'task', task: 'none', name: '' } } } }, { id: 'q', type: 'symbol', bounds: { x: 50, y: 0, width: 10, height: 10 }, extensions: { txNotation: { module: 'bpmn', version: 1, data: { kind: 'task', task: 'none', name: '' } } } }], connectors: [{ id: 'm', type: 'straight', source: { kind: 'node', nodeId: 'p' }, target: { kind: 'node', nodeId: 'q' }, extensions: { txNotation: { module: 'bpmn', version: 1, data: { kind: 'message' } } } }] },
    );
    expect(message.ok && writeDiagramBpmnXml(message.value.getSnapshot()).diagnostics[0].code).toBe('message-without-pools');
  });

  it('writes pools, lanes, elements, flows and diagram interchange', () => {
    const store = process();
    const { xml, identities, diagnostics } = writeDiagramBpmnXml(store.getSnapshot());
    expect(diagnostics).toEqual([]);
    for (const part of ['<bpmn:collaboration', '<bpmn:participant id="shop" name="Shop"', '<bpmn:lane id="sales" name="Sales"><bpmn:flowNodeRef>start</bpmn:flowNodeRef>', '<bpmn:userTask id="check" name="Check" isForCompensation="true"><bpmn:standardLoopCharacteristics/>', 'attachedToRef="check" cancelActivity="false"', 'isInterrupting="false"', '<bpmn:exclusiveGateway id="ok" name="OK?" default="f4"/>', '<bpmn:conditionExpression', '<bpmn:subProcess id="sub" name="Pack"><bpmn:manualTask id="inner"', '<bpmn:callActivity id="call" name="Bill" calledElement="billing"><bpmn:multiInstanceLoopCharacteristics isSequential="true"/>', '<bpmn:transaction id="tx"', '<bpmn:messageEventDefinition/><bpmn:signalEventDefinition/>', '<bpmn:intermediateThrowEvent id="throw"', '<bpmn:messageFlow id="m1" name="notify" sourceRef="throw" targetRef="wait"/>', '<bpmn:dataObject id="doc_object" isCollection="true"/>', '<bpmn:dataStoreReference id="db" name="DB"/>', '<bpmn:text>Remember &amp; check</bpmn:text>', 'categoryValue id="group_value" value="Data"', 'associationDirection="One"', '<bpmn:dataOutputAssociation id="d1"><bpmn:targetRef>doc</bpmn:targetRef>', '<bpmn:dataInputAssociation id="d2"><bpmn:sourceRef>db</bpmn:sourceRef>', 'isExpanded="true"', 'isHorizontal="true"', '<di:waypoint']) {
      expect(xml).toContain(part);
    }
    expect(identities.get('1loose')).toBe('_1loose');
    expect(writeDiagramBpmnXml(store.getSnapshot(), { definitionsId: 'defs', exporter: 'me' }).xml).toContain('id="defs"');
  });

  it('reads what it writes, one undo step at a time', () => {
    const store = process();
    const { xml } = writeDiagramBpmnXml(store.getSnapshot());
    const result = readDiagramBpmnXml(xml);
    if (!result.ok) {
      throw new Error(result.diagnostics[0].message);
    }
    expect(result.value.counts).toEqual({ pools: 2, elements: 16, flows: 9 });
    const loaded = createDiagramStore(result.value.model, { notationModules: [createDiagramBpmnModule()] });
    if (!loaded.ok) {
      throw new Error(loaded.diagnostics[0].message);
    }
    const model = loaded.value.getSnapshot();
    const kinds = model.nodes.map((node) => readDiagramBpmnElement(node)?.kind).filter(Boolean);
    expect(new Set(kinds)).toEqual(new Set(['event', 'task', 'gateway', 'subprocess', 'call', 'data-object', 'data-store', 'annotation', 'group']));
    expect(model.nodes.find((node) => node.id === 'late')?.attachment?.nodeId).toBe('check');
    expect(model.nodes.find((node) => node.id === 'inner')?.parentId).toBe('sub');
    expect(readDiagramBpmnFlow(model.connectors.find((connector) => connector.id === 'f4') as never)).toEqual({ kind: 'sequence', default: true });
    expect(result.value.identities.get('1loose')).toBe('_1loose');
    expect(result.diagnostics).toEqual([]);
  });

  it('reports documents it cannot read and elements it leaves out', () => {
    expect(readDiagramBpmnXml('<x').diagnostics[0].code).toBe('invalid-xml');
    expect(readDiagramBpmnXml('<root/>').diagnostics[0].code).toBe('not-bpmn');
    const result = readDiagramBpmnXml(`<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process id="p"><task id="t" name="T"/><choreographyTask id="c"/><task/><sequenceFlow id="s" sourceRef="t" targetRef="ghost"/><boundaryEvent id="b" attachedToRef="ghost"/><subProcess id="col"><task id="inside"/></subProcess><dataObject id="o"/></process></definitions>`);
    if (!result.ok) {
      throw new Error('read');
    }
    expect(result.diagnostics.map((entry) => entry.code)).toEqual(['no-layout', 'unsupported', 'unsupported', 'no-layout', 'collapsed-content', 'missing-reference', 'missing-reference']);
  });
});

@Component({
  imports: [TxDiagram, TxDiagramViewport, TxDiagramBpmnXml],
  template: `
    <tx-diagram [store]="store">
      <tx-diagram-viewport style="width: 400px; height: 300px" />
      <tx-diagram-bpmn-xml (imported)="imports = imports + 1" />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly store = process();
  readonly panel = viewChild.required(TxDiagramBpmnXml);
  imports = 0;
}

@Component({
  imports: [TxDiagram, TxDiagramViewport, TxDiagramBpmnXml],
  template: `
    <tx-diagram [store]="store">
      <tx-diagram-viewport style="width: 400px; height: 300px" />
      <tx-diagram-bpmn-xml />
    </tx-diagram>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Refusing {
  readonly store = (() => {
    const created = createDiagramStore(process().getSnapshot(), { notationModules: [createDiagramBpmnModule()], beforeTransaction: () => false });
    if (!created.ok) {
      throw new Error('store');
    }
    return created.value;
  })();
  readonly panel = viewChild.required(TxDiagramBpmnXml);
}

describe('BPMN XML panel', () => {
  afterEach(() => {
    delete (URL as { createObjectURL?: unknown }).createObjectURL;
    delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL;
  });

  it('exports, previews, accepts and rejects', async () => {
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => 'blob:x' });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => undefined });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const panel = fixture.componentInstance.panel();
    panel.download();
    expect(panel.source()).toContain('<bpmn:definitions');
    expect(panel.status()).toBe('The page was exported.');
    expect(panel.preview().ok).toBe(true);
    expect(panel.status()).toContain('Read 2 pool(s)');
    expect(panel.accept()).toBe(true);
    expect(fixture.componentInstance.imports).toBe(1);
    expect(panel.accept()).toBe(false);
    panel.source.set('<broken');
    panel.preview();
    expect(panel.status()).toBe('The document could not be imported.');
    panel.reject();
    expect(panel.result()).toBeNull();
    await panel.open(undefined);
    await panel.open({ text: async () => '<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process id="p"><task id="t"/></process></definitions>' } as Blob);
    expect(panel.result()?.ok).toBe(true);
    panel.source.set(MESSY);
    panel.preview();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.tx-diagram-bpmn-xml-diagnostics li').length).toBeGreaterThan(0);
  });

  it('reports a store that refuses the import', () => {
    const fixture = TestBed.createComponent(Refusing);
    fixture.detectChanges();
    const panel = fixture.componentInstance.panel();
    panel.source.set(panel.export() ?? '');
    panel.preview();
    expect(panel.accept()).toBe(false);
    expect(panel.status()).toBe('The change was refused before it applied.');
  });

  it('works without a diagram', () => {
    const fixture = TestBed.createComponent(TxDiagramBpmnXml);
    fixture.detectChanges();
    expect(fixture.componentInstance.export()).toBeNull();
    fixture.componentInstance.download();
    expect(fixture.componentInstance.accept()).toBe(false);
  });
});
