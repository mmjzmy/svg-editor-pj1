import { Shape, type GeometrySnapshot } from './Shape.js';
import { Numbers } from './Numbers.js';
import type { ShapeVisitor } from './ShapeVisitor.js';

export class Group extends Shape {
  #children: Shape[] = [];
  constructor(id: string) { super(id, {}); }
  override get tag(): string { return 'g'; }
  override get children(): readonly Shape[] { return [...this.#children]; }
  override asContainer(): Group { return this; }
  canUngroup(): boolean { return true; }

  /** ISP (Lecture 14): container-specific ungroup error text lives on Group, not on Leaf Shape. */
  ungroupErrorMessage(id: string): string { return `cannot ungroup ${id}`; }

  /** Visitor Pattern (Lecture 03): double dispatch onto container role, then recurse children. */
  override accept(visitor: ShapeVisitor): void {
    visitor.visitContainer(this);
    for (const child of this.#children) child.accept(visitor);
  }

  /** Iterator Pattern (Lecture 07): exposes child traversal without leaking mutable array. */
  override childIterator(): Iterator<Shape> {
    let index = 0;
    const snapshot = [...this.#children];
    return {
      next(): IteratorResult<Shape> {
        if (index < snapshot.length) return { value: snapshot[index++]!, done: false };
        return { value: undefined, done: true };
      },
    };
  }

  override captureGeometry(target = new Map<string, ReadonlyMap<string, number>>()): Map<string, ReadonlyMap<string, number>> {
    super.captureGeometry(target);
    for (const child of this.#children) child.captureGeometry(target);
    return target;
  }

  override restoreGeometry(snapshot: GeometrySnapshot): void {
    super.restoreGeometry(snapshot);
    for (const child of this.#children) child.restoreGeometry(snapshot);
  }

  override move(dx: number, dy: number): void {
    Numbers.parse(dx, 'dx'); Numbers.parse(dy, 'dy');
    for (const child of this.#children) child.move(dx, dy);
  }
  override scale(factor: number): void {
    Numbers.positive(factor, 'scale factor');
    for (const child of this.#children) child.scale(factor);
  }
  override clone(): Group {
    const copy = this.copyInto(new Group(this.id));
    for (const child of this.#children) copy.insert(child.clone());
    return copy;
  }
  override summary(): string { return this.describe(''); }
  contains(shape: Shape): boolean {
    return this === shape || this.#children.some(child => child === shape || child.asContainer()?.contains(shape));
  }
  insert(shape: Shape, index = this.#children.length): void {
    if (shape.asContainer()?.contains(this)) {
      throw new Error(`cannot group a container into its own descendant: ${shape.id}`);
    }
    if (this.#children.includes(shape)) throw new Error(`shape already in container: ${shape.id}`);
    this.#children.splice(index, 0, shape);
  }
  remove(shape: Shape): number {
    const index = this.#children.indexOf(shape);
    if (index < 0) throw new Error(`shape not in container: ${shape.id}`);
    this.#children.splice(index, 1);
    return index;
  }

  /**
   * LSP fix (Lectures 06 & 14):
   * Same-container z-order rearrangement does NOT remove a child from its container,
   * so subclasses like Box that forbid removing required children remain fully substitutable.
   */
  reorderChild(shape: Shape, toFront: boolean): number {
    const index = this.#children.indexOf(shape);
    if (index < 0) throw new Error(`shape not in container: ${shape.id}`);
    this.#children.splice(index, 1);
    this.#children.splice(toFront ? this.#children.length : 0, 0, shape);
    return index;
  }

  /** Restores a direct child to an exact index (used by incremental ZOrderCommand.undo). */
  moveChildToIndex(shape: Shape, targetIndex: number): void {
    const index = this.#children.indexOf(shape);
    if (index < 0) throw new Error(`shape not in container: ${shape.id}`);
    this.#children.splice(index, 1);
    this.#children.splice(targetIndex, 0, shape);
  }
}
