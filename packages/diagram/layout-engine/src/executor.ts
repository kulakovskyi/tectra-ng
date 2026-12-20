import { bracketDiagramLayout, familyDiagramLayout } from './domain';
import { forceDiagramLayout } from './force';
import { layeredDiagramLayout } from './layered';
import type { DiagramLayoutExecutor, DiagramLayoutInput, DiagramLayoutJob, DiagramLayoutProgress, DiagramLayoutProvider, DiagramLayoutResult } from './layout.types';
import { specializedDiagramLayout } from './specialized';
import { structuredDiagramLayout } from './structured';
import { mindMapDiagramLayout, radialDiagramLayout, treeDiagramLayout } from './tree';
import { vennDiagramLayout } from './venn';

/** The built-in providers by id; only these run in a worker. */
export const DIAGRAM_LAYOUT_PROVIDERS: ReadonlyMap<string, DiagramLayoutProvider> = new Map(
  [layeredDiagramLayout, treeDiagramLayout, mindMapDiagramLayout, radialDiagramLayout, forceDiagramLayout, bracketDiagramLayout, familyDiagramLayout, structuredDiagramLayout, specializedDiagramLayout, vennDiagramLayout].map((provider) => [provider.id, provider]),
);

function error(code: string, message: string): Error {
  const value = new Error(message);
  value.name = code;
  return value;
}

const SLICE_MS = 8;

/** Runs a provider on the main thread in short slices, yielding to the browser between them. */
export const executeDiagramLayout: DiagramLayoutExecutor = (provider, input, progress) => {
  let cancelled = false;
  let reject: (reason: Error) => void = () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const result = new Promise<DiagramLayoutResult>((resolve, fail) => {
    reject = fail;
    let generator: Generator<DiagramLayoutProgress, DiagramLayoutResult, void>;
    try {
      generator = provider.create(input);
    } catch (thrown) {
      fail(error('execution', thrown instanceof Error ? thrown.message : 'The layout could not start.'));
      return;
    }
    const step = () => {
      timer = undefined;
      if (cancelled) {
        return;
      }
      const started = Date.now();
      try {
        for (;;) {
          const next = generator.next();
          if (next.done) {
            resolve(next.value);
            return;
          }
          progress(next.value);
          if (Date.now() - started >= SLICE_MS) {
            timer = setTimeout(step, 0);
            return;
          }
        }
      } catch (thrown) {
        fail(error('execution', thrown instanceof Error ? thrown.message : 'The layout failed.'));
      }
    };
    timer = setTimeout(step, 0);
  });
  return {
    result,
    cancel: () => {
      if (cancelled) {
        return;
      }
      cancelled = true;
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      reject(error('cancelled', 'The layout was cancelled.'));
    },
  };
};

/** A message from the page to a layout worker. */
export interface DiagramLayoutWorkerRequest {
  /** Message kind. */
  readonly type: 'run';
  /** Id of a built-in provider. */
  readonly provider: string;
  /** The captured input. */
  readonly input: DiagramLayoutInput;
}

/** A message from a layout worker to the page. */
export type DiagramLayoutWorkerMessage =
  | { readonly type: 'progress'; readonly progress: DiagramLayoutProgress }
  | { readonly type: 'result'; readonly result: DiagramLayoutResult; readonly computeMs: number; readonly maxStepMs: number }
  | { readonly type: 'error'; readonly message: string };

/** Runs one request inside a worker: `self.onmessage = (event) => runDiagramLayoutWorker(event.data, (message) => self.postMessage(message))`. */
export function runDiagramLayoutWorker(request: DiagramLayoutWorkerRequest, post: (message: DiagramLayoutWorkerMessage) => void): void {
  const provider = request?.type === 'run' ? DIAGRAM_LAYOUT_PROVIDERS.get(request.provider) : undefined;
  if (!provider) {
    post({ type: 'error', message: 'The worker got a request it does not know.' });
    return;
  }
  const started = Date.now();
  let maxStepMs = 0;
  try {
    const generator = provider.create(request.input);
    for (;;) {
      const before = Date.now();
      const next = generator.next();
      maxStepMs = Math.max(maxStepMs, Date.now() - before);
      if (next.done) {
        post({ type: 'result', result: next.value, computeMs: Date.now() - started, maxStepMs });
        return;
      }
      post({ type: 'progress', progress: next.value });
    }
  } catch (thrown) {
    post({ type: 'error', message: thrown instanceof Error ? thrown.message : 'The layout failed.' });
  }
}

/** Timings of a worker run. */
export interface DiagramLayoutWorkerMetrics {
  /** Time spent computing in the worker. */
  readonly computeMs: number;
  /** Longest single step. */
  readonly maxStepMs: number;
  /** Time spent outside the computation: start, transfer and messages. */
  readonly transportMs: number;
  /** Where the result came from. */
  readonly mode: 'worker' | 'fallback';
}

/** Options of `createDiagramLayoutWorkerExecutor`. */
export interface DiagramLayoutWorkerOptions {
  /** Creates a new module worker for every job. */
  readonly createWorker: () => Worker;
  /** Runs the job when the worker cannot (it fails to start, load, answer or finish in time); failures stay failures without it. */
  readonly fallback?: DiagramLayoutExecutor;
  /** Most time a job may take, 30,000 ms by default. */
  readonly timeoutMs?: number;
  /** Called with the timings of every finished job. */
  readonly metrics?: (metrics: DiagramLayoutWorkerMetrics) => void;
}

/** An executor that runs built-in providers in a worker, one worker per job. */
export function createDiagramLayoutWorkerExecutor(options: DiagramLayoutWorkerOptions): DiagramLayoutExecutor {
  return (provider, input, progress): DiagramLayoutJob => {
    let cancelled = false;
    let worker: Worker | null = null;
    let fallbackJob: DiagramLayoutJob | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reject: (reason: Error) => void = () => undefined;
    const started = Date.now();
    const cleanup = () => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.terminate();
        worker = null;
      }
    };
    const result = new Promise<DiagramLayoutResult>((resolve, fail) => {
      reject = fail;
      const fallback = (message: string) => {
        cleanup();
        if (cancelled) {
          return;
        }
        if (!options.fallback) {
          fail(error('execution', message));
          return;
        }
        const fallbackStarted = Date.now();
        fallbackJob = options.fallback(provider, input, progress);
        fallbackJob.result.then(
          (value) => {
            options.metrics?.({ computeMs: Date.now() - fallbackStarted, maxStepMs: 0, transportMs: 0, mode: 'fallback' });
            resolve(value);
          },
          (reason: unknown) => fail(reason instanceof Error ? reason : error('execution', 'The layout failed.')),
        );
      };
      if (DIAGRAM_LAYOUT_PROVIDERS.get(provider.id) !== provider) {
        fallback(`The worker runs only the built-in layouts, not ${provider.id}.`);
        return;
      }
      try {
        worker = options.createWorker();
      } catch (thrown) {
        fallback(thrown instanceof Error ? thrown.message : 'The worker could not start.');
        return;
      }
      worker.onmessage = (event: MessageEvent<DiagramLayoutWorkerMessage>) => {
        const message = event.data;
        if (message?.type === 'progress') {
          progress(message.progress);
        } else if (message?.type === 'result') {
          cleanup();
          options.metrics?.({ computeMs: message.computeMs, maxStepMs: message.maxStepMs, transportMs: Math.max(0, Date.now() - started - message.computeMs), mode: 'worker' });
          resolve(message.result);
        } else {
          fallback(message?.type === 'error' ? message.message : 'The worker sent a message it should not.');
        }
      };
      worker.onerror = (event) => {
        event.preventDefault?.();
        fallback(event.message || 'The worker failed.');
      };
      timer = setTimeout(() => fallback('The worker did not finish in time.'), options.timeoutMs ?? 30_000);
      try {
        worker.postMessage({ type: 'run', provider: provider.id, input } satisfies DiagramLayoutWorkerRequest);
      } catch (thrown) {
        fallback(thrown instanceof Error ? thrown.message : 'The input could not be sent to the worker.');
      }
    });
    return {
      result,
      cancel: () => {
        if (cancelled) {
          return;
        }
        cancelled = true;
        cleanup();
        fallbackJob?.cancel();
        reject(error('cancelled', 'The layout was cancelled.'));
      },
    };
  };
}
