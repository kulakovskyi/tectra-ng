import { DIAGRAM_LAYOUT_PROVIDERS, type DiagramLayoutWorkerMessage, type DiagramLayoutWorkerMetrics, createDiagramLayoutWorkerExecutor, executeDiagramLayout, runDiagramLayoutWorker } from './executor';
import { layeredDiagramLayout } from './layered';
import type { DiagramLayoutInput, DiagramLayoutProgress, DiagramLayoutProvider, DiagramLayoutResult } from './layout.types';
import { layoutInput, unit } from './spec-helpers';

const input = layoutInput([unit('a'), unit('b')], [['a', 'b']]);

class FakeWorker {
  static last: FakeWorker | null = null;
  onmessage: ((event: MessageEvent<DiagramLayoutWorkerMessage>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;
  sent: unknown = null;
  constructor(private readonly behaviour: 'answer' | 'silent' | 'error' | 'crash' | 'odd' | 'unsendable') {
    FakeWorker.last = this;
  }
  postMessage(message: { provider: string; input: DiagramLayoutInput }): void {
    if (this.behaviour === 'unsendable') {
      throw new Error('cannot clone');
    }
    this.sent = message;
    queueMicrotask(() => {
      if (this.behaviour === 'answer') {
        runDiagramLayoutWorker({ type: 'run', provider: message.provider, input: message.input }, (reply) => this.onmessage?.({ data: reply } as MessageEvent<DiagramLayoutWorkerMessage>));
      } else if (this.behaviour === 'error') {
        this.onmessage?.({ data: { type: 'error', message: 'broken' } } as MessageEvent<DiagramLayoutWorkerMessage>);
      } else if (this.behaviour === 'odd') {
        this.onmessage?.({ data: { type: 'hello' } } as unknown as MessageEvent<DiagramLayoutWorkerMessage>);
      } else if (this.behaviour === 'crash') {
        this.onerror?.({ message: '', preventDefault: () => undefined } as unknown as ErrorEvent);
      }
    });
  }
  terminate(): void {
    this.terminated = true;
  }
}

function worker(behaviour: ConstructorParameters<typeof FakeWorker>[0]): () => Worker {
  return () => new FakeWorker(behaviour) as unknown as Worker;
}

describe('main-thread executor', () => {
  it('runs a provider in slices and reports progress', async () => {
    const progress: DiagramLayoutProgress[] = [];
    const now = vi.spyOn(Date, 'now');
    let clock = 0;
    now.mockImplementation(() => (clock += 5));
    const job = executeDiagramLayout(layeredDiagramLayout, input, (entry) => progress.push(entry));
    const result = await job.result;
    now.mockRestore();
    expect(result.positions).toHaveLength(2);
    expect(progress.length).toBeGreaterThan(0);
    job.cancel();
  });

  it('rejects when cancelled, when the provider cannot start and when it throws', async () => {
    const job = executeDiagramLayout(layeredDiagramLayout, input, () => undefined);
    job.cancel();
    job.cancel();
    await expect(job.result).rejects.toMatchObject({ name: 'cancelled' });
    const unstartable: DiagramLayoutProvider = {
      ...layeredDiagramLayout,
      create: () => {
        throw new Error('no start');
      },
    };
    await expect(executeDiagramLayout(unstartable, input, () => undefined).result).rejects.toMatchObject({ name: 'execution', message: 'no start' });
    const odd: DiagramLayoutProvider = {
      ...layeredDiagramLayout,
      create: () => {
        throw 'odd';
      },
    };
    await expect(executeDiagramLayout(odd, input, () => undefined).result).rejects.toMatchObject({ message: 'The layout could not start.' });
    const throwing: DiagramLayoutProvider = {
      ...layeredDiagramLayout,
      create: () =>
        (function* (): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
          yield* [];
          throw new Error('mid-way');
        })(),
    };
    await expect(executeDiagramLayout(throwing, input, () => undefined).result).rejects.toMatchObject({ message: 'mid-way' });
    const oddly: DiagramLayoutProvider = {
      ...layeredDiagramLayout,
      create: () =>
        (function* (): Generator<DiagramLayoutProgress, DiagramLayoutResult, void> {
          yield* [];
          throw 'odd';
        })(),
    };
    await expect(executeDiagramLayout(oddly, input, () => undefined).result).rejects.toMatchObject({ message: 'The layout failed.' });
  });
});

describe('worker runner', () => {
  it('answers a run with progress and a result', () => {
    const messages: DiagramLayoutWorkerMessage[] = [];
    runDiagramLayoutWorker({ type: 'run', provider: 'layered', input }, (message) => messages.push(message));
    expect(messages.at(-1)?.type).toBe('result');
    expect(messages.some((message) => message.type === 'progress')).toBe(true);
  });

  it('reports requests it does not know and inputs that break', () => {
    const messages: DiagramLayoutWorkerMessage[] = [];
    runDiagramLayoutWorker({ type: 'run', provider: 'mystery', input }, (message) => messages.push(message));
    runDiagramLayoutWorker(null as never, (message) => messages.push(message));
    runDiagramLayoutWorker({ type: 'run', provider: 'layered', input: null as never }, (message) => messages.push(message));
    expect(messages.map((message) => message.type)).toEqual(['error', 'error', 'error']);
    expect(DIAGRAM_LAYOUT_PROVIDERS.size).toBe(10);
  });
});

describe('worker executor', () => {
  it('runs in a worker, reports progress and metrics and closes the worker', async () => {
    const metrics: DiagramLayoutWorkerMetrics[] = [];
    const progress: DiagramLayoutProgress[] = [];
    const execute = createDiagramLayoutWorkerExecutor({ createWorker: worker('answer'), metrics: (entry) => metrics.push(entry) });
    const result = await execute(layeredDiagramLayout, input, (entry) => progress.push(entry)).result;
    expect(result.positions).toHaveLength(2);
    expect(metrics[0].mode).toBe('worker');
    expect(progress.length).toBeGreaterThan(0);
    expect(FakeWorker.last?.terminated).toBe(true);
  });

  it('falls back when the worker fails and fails without a fallback', async () => {
    const metrics: DiagramLayoutWorkerMetrics[] = [];
    for (const behaviour of ['error', 'crash', 'odd', 'unsendable'] as const) {
      const execute = createDiagramLayoutWorkerExecutor({ createWorker: worker(behaviour), fallback: executeDiagramLayout, metrics: (entry) => metrics.push(entry) });
      expect((await execute(layeredDiagramLayout, input, () => undefined).result).positions).toHaveLength(2);
    }
    expect(metrics.every((entry) => entry.mode === 'fallback')).toBe(true);
    await expect(createDiagramLayoutWorkerExecutor({ createWorker: worker('error') })(layeredDiagramLayout, input, () => undefined).result).rejects.toMatchObject({ name: 'execution', message: 'broken' });
    await expect(createDiagramLayoutWorkerExecutor({ createWorker: worker('crash') })(layeredDiagramLayout, input, () => undefined).result).rejects.toMatchObject({ message: 'The worker failed.' });
    const unstartable = () => {
      throw new Error('no worker');
    };
    await expect(createDiagramLayoutWorkerExecutor({ createWorker: unstartable })(layeredDiagramLayout, input, () => undefined).result).rejects.toMatchObject({ message: 'no worker' });
    const odd = () => {
      throw 'odd';
    };
    await expect(createDiagramLayoutWorkerExecutor({ createWorker: odd })(layeredDiagramLayout, input, () => undefined).result).rejects.toMatchObject({ message: 'The worker could not start.' });
    const sendOdd = () =>
      ({
        postMessage: () => {
          throw 'odd';
        },
        terminate: () => undefined,
      }) as unknown as Worker;
    await expect(createDiagramLayoutWorkerExecutor({ createWorker: sendOdd })(layeredDiagramLayout, input, () => undefined).result).rejects.toMatchObject({ message: 'The input could not be sent to the worker.' });
  });

  it('runs custom providers only through the fallback', async () => {
    const custom: DiagramLayoutProvider = { ...layeredDiagramLayout, id: 'layered' };
    await expect(createDiagramLayoutWorkerExecutor({ createWorker: worker('answer') })(custom, input, () => undefined).result).rejects.toMatchObject({ message: 'The worker runs only the built-in layouts, not layered.' });
    expect((await createDiagramLayoutWorkerExecutor({ createWorker: worker('answer'), fallback: executeDiagramLayout })(custom, input, () => undefined).result).positions).toHaveLength(2);
    const failing = createDiagramLayoutWorkerExecutor({
      createWorker: worker('answer'),
      fallback: () => ({ result: Promise.reject('odd'), cancel: () => undefined }),
    });
    await expect(failing(custom, input, () => undefined).result).rejects.toMatchObject({ message: 'The layout failed.' });
  });

  it('times out, and cancels the worker and the fallback', async () => {
    vi.useFakeTimers();
    try {
      const silent = createDiagramLayoutWorkerExecutor({ createWorker: worker('silent'), timeoutMs: 100 });
      const job = silent(layeredDiagramLayout, input, () => undefined);
      const settled = expect(job.result).rejects.toMatchObject({ message: 'The worker did not finish in time.' });
      await vi.advanceTimersByTimeAsync(150);
      await settled;
      const waiting = createDiagramLayoutWorkerExecutor({ createWorker: worker('silent') })(layeredDiagramLayout, input, () => undefined);
      waiting.cancel();
      waiting.cancel();
      await expect(waiting.result).rejects.toMatchObject({ name: 'cancelled' });
      const cancelFallback = vi.fn();
      const viaFallback = createDiagramLayoutWorkerExecutor({ createWorker: worker('error'), fallback: () => ({ result: new Promise<DiagramLayoutResult>(() => undefined), cancel: cancelFallback }) })(layeredDiagramLayout, input, () => undefined);
      await vi.advanceTimersByTimeAsync(0);
      viaFallback.cancel();
      expect(cancelFallback).toHaveBeenCalled();
      await expect(viaFallback.result).rejects.toMatchObject({ name: 'cancelled' });
      const lateFailure = createDiagramLayoutWorkerExecutor({ createWorker: worker('error'), fallback: executeDiagramLayout })(layeredDiagramLayout, input, () => undefined);
      lateFailure.cancel();
      await expect(lateFailure.result).rejects.toMatchObject({ name: 'cancelled' });
      await vi.advanceTimersByTimeAsync(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
