import { createDiagramPersistenceCodec, DIAGRAM_CODEC_LIMITS, deserializeDiagramModel, type DiagramMigrationProfile, serializeDiagramModel } from './codec';
import { DIAGRAM_MODEL_LIMITS } from './json';
import type { DiagramJsonObject, DiagramModel } from './model.types';
import { createDiagramModel } from './normalize';

function model(): DiagramModel {
  const result = createDiagramModel({ nodes: [{ id: 'a', type: 'task', bounds: { x: 0, y: 0, width: 10, height: 10 } }] });
  if (!result.ok) {
    throw new Error('fixture');
  }
  return result.value;
}

function codes<T>(result: { ok: boolean; diagnostics: readonly { code: string }[] } & T): string[] {
  return result.diagnostics.map((item) => item.code);
}

describe('diagram codec', () => {
  it('round-trips native JSON', () => {
    const saved = serializeDiagramModel(model());
    expect(saved.ok).toBe(true);
    const loaded = saved.ok ? deserializeDiagramModel(saved.value) : saved;
    expect(loaded.ok && loaded.value).toEqual(model());
  });

  it('refuses to serialise an invalid or oversized model', () => {
    expect(codes(serializeDiagramModel({ ...model(), id: '' }))).toEqual(['invalid-id']);
    const huge = { ...model(), data: { text: 'x'.repeat(DIAGRAM_MODEL_LIMITS.textLength) } };
    expect(codes(serializeDiagramModel(huge))).toEqual(['resource-limit']);
  });

  it('reads only valid, versioned documents', () => {
    expect(codes(deserializeDiagramModel(1 as never))).toEqual(['invalid-json']);
    expect(codes(deserializeDiagramModel('{'))).toEqual(['invalid-json']);
    expect(codes(deserializeDiagramModel('x'.repeat(DIAGRAM_MODEL_LIMITS.textLength + 1)))).toEqual(['resource-limit']);
    expect(codes(deserializeDiagramModel('[]'))).toEqual(['invalid-schema']);
    expect(codes(deserializeDiagramModel('{"nodes":[]}'))).toEqual(['invalid-schema']);
    expect(codes(deserializeDiagramModel('{"schemaVersion":2,"nodes":[]}'))).toEqual(['unsupported-version']);
    const deep = '{"schemaVersion":1,"nodes":[],"data":' + '{"a":'.repeat(70) + '1' + '}'.repeat(71);
    expect(codes(deserializeDiagramModel(deep))).toEqual(['resource-limit']);
  });

  it('upgrades application envelopes step by step', () => {
    const payload = JSON.parse(JSON.stringify(model())) as DiagramJsonObject;
    const seen: boolean[] = [];
    const profile: DiagramMigrationProfile = {
      format: 'acme.flow',
      currentVersion: 3,
      steps: [
        {
          from: 1,
          to: 2,
          migrate: (value) => {
            seen.push(Object.isFrozen(value));
            return { ...(value as DiagramJsonObject), data: { step: 2 } };
          },
        },
        { from: 2, to: 3, migrate: (value) => ({ ...(value as DiagramJsonObject), data: { step: 3 } }) },
      ],
    };
    const codec = createDiagramPersistenceCodec([profile]);
    expect(codec.ok).toBe(true);
    if (!codec.ok) {
      return;
    }
    const decoded = codec.value.decode(JSON.stringify({ format: 'acme.flow', version: 1, payload }));
    expect(decoded.ok && decoded.value.model.data).toEqual({ step: 3 });
    expect(decoded.ok && decoded.value.migrations).toEqual([{ from: 1, to: 2 }, { from: 2, to: 3 }]);
    expect(seen).toEqual([true]);
    const current = codec.value.decode(JSON.stringify({ format: 'acme.flow', version: 3, payload }));
    expect(current.ok && current.value.migrations).toEqual([]);
    const native = codec.value.decode(JSON.stringify(payload));
    expect(native.ok && native.value.model).toEqual(model());
  });

  it('reports envelope problems', () => {
    const payload = JSON.parse(JSON.stringify(model())) as DiagramJsonObject;
    const created = createDiagramPersistenceCodec([
      { format: 'gap', currentVersion: 3, steps: [{ from: 1, to: 2, migrate: (value) => value }] },
      {
        format: 'throws',
        currentVersion: 2,
        steps: [
          {
            from: 1,
            to: 2,
            migrate: () => {
              throw new Error('x');
            },
          },
        ],
      },
      { format: 'nan', currentVersion: 2, steps: [{ from: 1, to: 2, migrate: () => Number.NaN }] },
      { format: 'empty', currentVersion: 2, steps: [{ from: 1, to: 2, migrate: () => ({ nodes: [] }) }] },
    ]);
    if (!created.ok) {
      throw new Error('fixture');
    }
    const decode = (format: string, version: unknown) => codes(created.value.decode(JSON.stringify({ format, version, payload })));
    expect(decode('none', 1)).toEqual(['unknown-format']);
    expect(decode('gap', 0)).toEqual(['invalid-schema']);
    expect(decode('gap', 9)).toEqual(['future-version']);
    expect(decode('gap', 1)).toEqual(['migration-gap']);
    expect(decode('throws', 1)).toEqual(['migration-failed']);
    expect(decode('nan', 1)).toEqual(['migration-failed', 'invalid-json']);
    expect(decode('empty', 1)).toEqual(['invalid-schema']);
    expect(codes(created.value.decode('{'))).toEqual(['invalid-json']);
    expect(codes(created.value.decode('{"schemaVersion":1,"nodes":"x"}'))).toEqual(['invalid-schema']);
  });

  it('validates migration profiles', () => {
    const paths = (profiles: unknown) => {
      const result = createDiagramPersistenceCodec(profiles as DiagramMigrationProfile[]);
      return result.ok ? [] : result.diagnostics.map((item) => item.path);
    };
    const step = { from: 1, to: 2, migrate: (value: never) => value };
    expect(paths('x')).toEqual(['']);
    expect(paths(Array.from({ length: DIAGRAM_CODEC_LIMITS.profiles + 1 }, (_, index) => ({ format: `f${index}`, currentVersion: 1, steps: [] })))).toEqual(['']);
    expect(paths([null, { format: '1bad', currentVersion: 1, steps: [] }])).toEqual(['/0/format', '/1/format']);
    expect(paths([{ format: 'a', currentVersion: 0, steps: 'x' }])).toEqual(['/0/currentVersion', '/0/steps']);
    expect(paths([{ format: 'a', currentVersion: 2, steps: [step, step, { from: 2, to: 1, migrate: step.migrate }, null] }, { format: 'a', currentVersion: 1, steps: [] }])).toEqual([
      '/0/steps/1/from',
      '/0/steps/2',
      '/0/steps/3',
      '/1/format',
    ]);
    expect(createDiagramPersistenceCodec().ok).toBe(true);
  });
});
