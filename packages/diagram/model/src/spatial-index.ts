import type { DiagramBounds } from './model.types';

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface Entry extends Box {
  readonly id: string;
}

interface TreeNode extends Box {
  leaf: boolean;
  height: number;
  children: (TreeNode | Entry)[];
}

const MAX_ENTRIES = 8;
const MIN_ENTRIES = 3;

function toBox(bounds: DiagramBounds): Box {
  return { minX: bounds.x, minY: bounds.y, maxX: bounds.x + bounds.width, maxY: bounds.y + bounds.height };
}

function emptyNode(leaf: boolean, height: number): TreeNode {
  return { leaf, height, children: [], minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

function extend(target: Box, box: Box): void {
  target.minX = Math.min(target.minX, box.minX);
  target.minY = Math.min(target.minY, box.minY);
  target.maxX = Math.max(target.maxX, box.maxX);
  target.maxY = Math.max(target.maxY, box.maxY);
}

function refresh(node: TreeNode): void {
  node.minX = Infinity;
  node.minY = Infinity;
  node.maxX = -Infinity;
  node.maxY = -Infinity;
  for (const child of node.children) {
    extend(node, child);
  }
}

function area(box: Box): number {
  return (box.maxX - box.minX) * (box.maxY - box.minY);
}

function enlarged(box: Box, add: Box): number {
  return (Math.max(box.maxX, add.maxX) - Math.min(box.minX, add.minX)) * (Math.max(box.maxY, add.maxY) - Math.min(box.minY, add.minY));
}

function intersects(left: Box, right: Box): boolean {
  return left.minX <= right.maxX && right.minX <= left.maxX && left.minY <= right.maxY && right.minY <= left.maxY;
}

function contains(outer: Box, inner: Box): boolean {
  return outer.minX <= inner.minX && outer.minY <= inner.minY && inner.maxX <= outer.maxX && inner.maxY <= outer.maxY;
}

/** A dynamic R-tree of ids by their boxes: insert, update, remove and range search in logarithmic time. */
export class DiagramSpatialIndex {
  private root = emptyNode(true, 1);
  private readonly entries = new Map<string, Entry>();

  /** Number of ids in the index. */
  get size(): number {
    return this.entries.size;
  }

  /** Adds an id, or moves it when it is already there. */
  set(id: string, bounds: DiagramBounds): void {
    const previous = this.entries.get(id);
    const box = toBox(bounds);
    if (previous && previous.minX === box.minX && previous.minY === box.minY && previous.maxX === box.maxX && previous.maxY === box.maxY) {
      return;
    }
    if (previous) {
      this.remove(id);
    }
    const entry: Entry = { id, ...box };
    this.entries.set(id, entry);
    this.insert(entry, 1);
  }

  /** Removes an id; unknown ids are ignored. */
  remove(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) {
      return;
    }
    this.entries.delete(id);
    const path: TreeNode[] = [];
    if (!this.findLeaf(this.root, entry, path)) {
      return;
    }
    const leaf = path[path.length - 1];
    leaf.children.splice(leaf.children.indexOf(entry), 1);
    this.condense(path);
  }

  /** Ids whose boxes overlap or touch the bounds. */
  search(bounds: DiagramBounds): string[] {
    const box = toBox(bounds);
    const found: string[] = [];
    const stack: TreeNode[] = intersects(this.root, box) ? [this.root] : [];
    while (stack.length > 0) {
      const node = stack.pop() as TreeNode;
      for (const child of node.children) {
        if (!intersects(child, box)) {
          continue;
        }
        if (node.leaf) {
          found.push((child as Entry).id);
        } else {
          stack.push(child as TreeNode);
        }
      }
    }
    return found;
  }

  /** Removes every id. */
  clear(): void {
    this.root = emptyNode(true, 1);
    this.entries.clear();
  }

  private findLeaf(node: TreeNode, entry: Entry, path: TreeNode[]): boolean {
    path.push(node);
    if (node.leaf) {
      if (node.children.includes(entry)) {
        return true;
      }
    } else {
      for (const child of node.children) {
        if (contains(child, entry) && this.findLeaf(child as TreeNode, entry, path)) {
          return true;
        }
      }
    }
    path.pop();
    return false;
  }

  private insert(item: Entry | TreeNode, level: number): void {
    const path: TreeNode[] = [];
    let node = this.root;
    path.push(node);
    while (node.height > level) {
      let best = node.children[0] as TreeNode;
      let bestGrowth = Infinity;
      let bestArea = Infinity;
      for (const child of node.children as TreeNode[]) {
        const childArea = area(child);
        const growth = enlarged(child, item) - childArea;
        if (growth < bestGrowth || (growth === bestGrowth && childArea < bestArea)) {
          best = child;
          bestGrowth = growth;
          bestArea = childArea;
        }
      }
      node = best;
      path.push(node);
    }
    node.children.push(item);
    extend(node, item);
    for (let index = path.length - 1; index >= 0; index -= 1) {
      if (path[index].children.length > MAX_ENTRIES) {
        this.split(path, index);
      } else {
        refresh(path[index]);
      }
    }
  }

  private split(path: TreeNode[], index: number): void {
    const node = path[index];
    const children = node.children;
    const axisX = [...children].sort((left, right) => left.minX - right.minX);
    const axisY = [...children].sort((left, right) => left.minY - right.minY);
    const ordered = this.margin(axisX) <= this.margin(axisY) ? axisX : axisY;
    let cut = MIN_ENTRIES;
    let bestOverlap = Infinity;
    for (let at = MIN_ENTRIES; at <= ordered.length - MIN_ENTRIES; at += 1) {
      const left = emptyNode(true, 0);
      const right = emptyNode(true, 0);
      ordered.slice(0, at).forEach((child) => extend(left, child));
      ordered.slice(at).forEach((child) => extend(right, child));
      const overlap = Math.max(0, Math.min(left.maxX, right.maxX) - Math.max(left.minX, right.minX)) * Math.max(0, Math.min(left.maxY, right.maxY) - Math.max(left.minY, right.minY));
      if (overlap < bestOverlap) {
        bestOverlap = overlap;
        cut = at;
      }
    }
    const sibling = emptyNode(node.leaf, node.height);
    node.children = ordered.slice(0, cut);
    sibling.children = ordered.slice(cut);
    refresh(node);
    refresh(sibling);
    if (index === 0) {
      const root = emptyNode(false, node.height + 1);
      root.children = [node, sibling];
      refresh(root);
      this.root = root;
    } else {
      path[index - 1].children.push(sibling);
      refresh(path[index - 1]);
    }
  }

  private margin(children: readonly (TreeNode | Entry)[]): number {
    let total = 0;
    for (let at = MIN_ENTRIES; at <= children.length - MIN_ENTRIES; at += 1) {
      const left = emptyNode(true, 0);
      const right = emptyNode(true, 0);
      children.slice(0, at).forEach((child) => extend(left, child));
      children.slice(at).forEach((child) => extend(right, child));
      total += left.maxX - left.minX + left.maxY - left.minY + right.maxX - right.minX + right.maxY - right.minY;
    }
    return total;
  }

  private condense(path: TreeNode[]): void {
    const orphans: (TreeNode | Entry)[] = [];
    for (let index = path.length - 1; index > 0; index -= 1) {
      const node = path[index];
      if (node.children.length < MIN_ENTRIES) {
        const parent = path[index - 1];
        parent.children.splice(parent.children.indexOf(node), 1);
        orphans.push(...(node.leaf ? node.children : this.leaves(node)));
      } else {
        refresh(node);
      }
    }
    refresh(path[0]);
    while (!this.root.leaf && this.root.children.length === 1) {
      this.root = this.root.children[0] as TreeNode;
    }
    if (!this.root.leaf && this.root.children.length === 0) {
      this.root = emptyNode(true, 1);
    }
    for (const orphan of orphans) {
      this.insert(orphan as Entry, 1);
    }
  }

  private leaves(node: TreeNode): Entry[] {
    if (node.leaf) {
      return node.children as Entry[];
    }
    return (node.children as TreeNode[]).flatMap((child) => this.leaves(child));
  }
}
