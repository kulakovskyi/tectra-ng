import { DiagramSpatialIndex } from './spatial-index';

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe('DiagramSpatialIndex', () => {
  it('finds ids by area, moves and removes them', () => {
    const index = new DiagramSpatialIndex();
    index.set('a', { x: 0, y: 0, width: 10, height: 10 });
    index.set('b', { x: 50, y: 50, width: 10, height: 10 });
    expect(index.search({ x: 5, y: 5, width: 1, height: 1 })).toEqual(['a']);
    index.set('a', { x: 0, y: 0, width: 10, height: 10 });
    index.set('a', { x: 100, y: 100, width: 10, height: 10 });
    expect(index.search({ x: 5, y: 5, width: 1, height: 1 })).toEqual([]);
    expect(index.search({ x: 0, y: 0, width: 200, height: 200 }).sort()).toEqual(['a', 'b']);
    index.remove('b');
    index.remove('missing');
    expect(index.size).toBe(1);
    index.clear();
    expect(index.search({ x: 0, y: 0, width: 200, height: 200 })).toEqual([]);
  });

  it('agrees with a brute-force search over many boxes and removals', () => {
    const next = random(7);
    const index = new DiagramSpatialIndex();
    const boxes = new Map<string, { x: number; y: number; width: number; height: number }>();
    for (let item = 0; item < 2000; item += 1) {
      const box = { x: next() * 5000, y: next() * 5000, width: 5 + next() * 60, height: 5 + next() * 60 };
      boxes.set(`n${item}`, box);
      index.set(`n${item}`, box);
    }
    for (let item = 0; item < 2000; item += 3) {
      boxes.delete(`n${item}`);
      index.remove(`n${item}`);
    }
    for (let item = 1; item < 2000; item += 7) {
      const box = { x: next() * 5000, y: next() * 5000, width: 20, height: 20 };
      if (boxes.has(`n${item}`)) {
        boxes.set(`n${item}`, box);
        index.set(`n${item}`, box);
      }
    }
    for (let query = 0; query < 50; query += 1) {
      const area = { x: next() * 5000, y: next() * 5000, width: next() * 800, height: next() * 800 };
      const expected = [...boxes]
        .filter(([, box]) => box.x <= area.x + area.width && area.x <= box.x + box.width && box.y <= area.y + area.height && area.y <= box.y + box.height)
        .map(([id]) => id)
        .sort();
      expect(index.search(area).sort()).toEqual(expected);
    }
    expect(index.size).toBe(boxes.size);
    for (const id of [...boxes.keys()]) {
      index.remove(id);
    }
    expect(index.size).toBe(0);
    expect(index.search({ x: 0, y: 0, width: 5000, height: 5000 })).toEqual([]);
  });
});
