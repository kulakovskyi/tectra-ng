# Diagram BPMN XML

`@tectra-ng/diagram/bpmn-xml` — BPMN 2.0 XML in and out: pools as participants with lanes, every element and flow of `@tectra-ng/diagram/bpmn`, and diagram interchange (shape bounds, edge waypoints). Documents are read by our own strict XML reader: no DTD, no entities beyond the five predefined ones, sizes capped.

```ts
import { TxDiagramBpmnXml, readDiagramBpmnXml, writeDiagramBpmnXml } from '@tectra-ng/diagram/bpmn-xml';
```

## Inputs — tx-diagram-bpmn-xml
| Name | Description |
|---|---|
| for | The diagram; the `tx-diagram` it sits in by default |
| filename | File name of the export without extension, `process` by default |

## Outputs — tx-diagram-bpmn-xml
| Name | Description |
|---|---|
| imported | An import was accepted: the result that replaced the diagram |

## Methods — tx-diagram-bpmn-xml
| Name | Description |
|---|---|
| export() | The XML of the shown page, or `null` |
| download() | Downloads the XML of the shown page and puts it into the editor |
| open(file) | Reads a file into the editor and previews it |
| preview() | Reads the XML in the editor without changing the diagram |
| accept() | Replaces the diagram with the previewed model as one undo step |
| reject() | Drops the preview |
| source | Signal: the XML in the editor |
| result | Signal: the last preview |
| status | Signal: the last message |

## Functions
| Name | Description |
|---|---|
| writeDiagramBpmnXml(model, options?) | XML of the BPMN records of a page (`pageId`, `definitionsId`, `exporter`), with the XML id of every record |
| readDiagramBpmnXml(text, limits?) | A model of BPMN records from XML, the XML id of every record, counts and diagnostics (`invalid-xml`, `not-bpmn`, `unsupported`, `missing-reference`, `no-layout`, `collapsed-content`) |
| parseDiagramXml(text, limits?) | The strict XML reader: elements with resolved namespaces; `bytes` 8,000,000, `depth` 64, `elements` 50,000, `attributes` 64 |
| escapeDiagramXml(text) | Text escaped for XML |

## Classes
| Name | Description |
|---|---|
| DiagramXmlError | A document the XML reader refused |

## Constants
| Name | Description |
|---|---|
| DIAGRAM_BPMN_NS | The BPMN 2.0 model namespace |
