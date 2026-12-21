/// <reference lib="webworker" />
import { runDiagramLayoutWorker } from '@tectra-ng/diagram/layout-engine';

addEventListener('message', (event: MessageEvent) => runDiagramLayoutWorker(event.data, (message) => postMessage(message)));
