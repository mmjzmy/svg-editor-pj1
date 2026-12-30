import { Group } from './Group.js';
import { Shape } from './Shape.js';
import { Numbers } from './Numbers.js';
import { ShapeIterator } from './ShapeIterator.js';
import type { ShapeVisitor } from './ShapeVisitor.js';

/**
 * ConcreteAggregate (Iterator Pattern, Lecture 07) & Document Root (Composite, Lecture 06).
 * Implements Iterable<Shape> via lazy pre-order ShapeIterator and supports Visitor traversal.
 */
export class SvgDocument implements Iterable<Shape> {
  #width: number;
  #height: number;
  readonly #root: Group;
  #rootAttributes: Record<string, string>;

  constructor(width = 800, height = 600, root = new Group('__canvas__'), attributes: Record<string, string> = {}) {
    this.#width = Numbers.positive(width, 'canvas width');
    this.#height = Numbers.positive(height, 'canvas height');
    this.#root = root;
    this.#rootAttributes = { ...attributes };
  }
  get width(): number { return this.#width; }
  get height(): number { return this.#height; }
  get root(): Group { return this.#root; }
  get rootAttributes(): Readonly<Record<string, string>> { return { ...this.#rootAttributes }; }

  /** Iterator Pattern (Lecture 07): creates a lazy pre-order iterator over all shapes in the document. */
  createIterator(): ShapeIterator {
    return new ShapeIterator(this.#root.childIterator());
  }

  [Symbol.iterator](): ShapeIterator {
    return this.createIterator();
  }

  /** Visitor Pattern (Lecture 03): accepts a ShapeVisitor across all top-level shapes and their subtrees. */
  accept(visitor: ShapeVisitor): void {
    for (const child of this.#root.children) child.accept(visitor);
  }

  /** Convenience snapshot view materialized from the lazy iterator. */
  get shapes(): readonly Shape[] {
    return [...this];
  }

  clone(): SvgDocument { return new SvgDocument(this.width, this.height, this.root.clone(), this.#rootAttributes); }
  resize(width: number, height: number): void {
    Numbers.positive(width, 'canvas width'); Numbers.positive(height, 'canvas height');
    this.#width = width; this.#height = height;
    // Resizing deliberately restores a 1px = 1 user-unit viewport.
    delete this.#rootAttributes.viewBox;
  }
  find(id: string): Shape {
    for (const node of this) {
      if (node.id === id) return node;
    }
    throw new Error(`no such shape: ${id}`);
  }
  container(id: string): Group {
    let shape: Shape | undefined;
    for (const node of this) {
      if (node.id === id) { shape = node; break; }
    }
    if (!shape) throw new Error(`no such container: ${id}`);
    const group = shape.asContainer();
    if (!group) throw new Error(`not a container: ${id}`);
    return group;
  }
  parent(shape: Shape): Group {
    if (this.root.children.includes(shape)) return this.root;
    for (const node of this) {
      const group = node.asContainer();
      if (group && group.children.includes(shape)) return group;
    }
    throw new Error(`no parent: ${shape.id}`);
  }
  assertAvailable(id: string): void {
    if (this.#rootAttributes.id === id) throw new Error(`id already exists: ${id}`);
    for (const node of this) {
      if (node.id === id) throw new Error(`id already exists: ${id}`);
    }
  }
  add(shape: Shape, parent = this.root, index?: number): void {
    const ids = new Set<string>();
    const validate = (node: Shape): void => {
      this.assertAvailable(node.id);
      if (ids.has(node.id)) throw new Error(`id already exists: ${node.id}`);
      ids.add(node.id);
      node.children.forEach(validate);
    };
    validate(shape);
    parent.insert(shape, index);
  }
  delete(id: string): Shape {
    return this.deleteWithLocation(id).shape;
  }
  /** Deletes a shape and returns its former parent & index for O(1) incremental undo (Lecture 08). */
  deleteWithLocation(id: string): { shape: Shape; parent: Group; index: number } {
    const shape = this.find(id);
    const parent = this.parent(shape);
    const index = parent.remove(shape);
    return { shape, parent, index };
  }
  group(id: string, ids: string[]): Group {
    this.assertAvailable(id);
    if (!ids.length) throw new Error('group requires at least one shape');
    if (new Set(ids).size !== ids.length) throw new Error('duplicate shape in group');
    const selected = ids.map(value => this.find(value));
    for (const node of selected) {
      if (selected.some(other => other !== node && node.asContainer()?.contains(other))) {
        throw new Error(`cannot group a container into its own descendant: ${node.id}`);
      }
    }
    const ordered = this.shapes.filter(node => selected.includes(node));
    const ancestors = (shape: Shape): Group[] => {
      const result: Group[] = [];
      let parent = this.parent(shape);
      while (true) {
        result.push(parent);
        if (parent === this.root) return result;
        parent = this.parent(parent);
      }
    };
    const parent = ancestors(ordered[0]!).find(candidate => ordered.every(node => candidate.contains(node)))!;
    const index = parent.children.findIndex(child => ordered.some(node => child === node || child.asContainer()?.contains(node)));
    const group = new Group(id);
    // Validate before detaching; preserve original document order rather than argument order.
    for (const node of ordered) { this.parent(node).remove(node); group.insert(node); }
    parent.insert(group, index);
    return group;
  }
  ungroup(id: string): number {
    const group = this.container(id);
    const parent = this.parent(group);
    if (parent === this.root) throw new Error(`cannot ungroup top-level container: ${id}`);
    if (!group.canUngroup()) throw new Error(group.ungroupErrorMessage(id));
    const index = parent.remove(group);
    const children = group.children;
    children.forEach((node, offset) => { group.remove(node); parent.insert(node, index + offset); });
    return children.length;
  }
  addTo(groupId: string, id: string): { oldParent: Group; oldIndex: number } {
    const group = this.container(groupId);
    const shape = this.find(id);
    if (shape === group || shape.asContainer()?.contains(group)) {
      throw new Error(`cannot group a container into its own descendant: ${id}`);
    }
    const oldParent = this.parent(shape);
    const oldIndex = oldParent.remove(shape);
    group.insert(shape);
    return { oldParent, oldIndex };
  }
  reorder(id: string, front: boolean): void {
    this.reorderWithIndex(id, front);
  }
  /** Reorders a shape within its current parent without triggering removal guards (LSP fix). */
  reorderWithIndex(id: string, front: boolean): { parent: Group; oldIndex: number } {
    const shape = this.find(id);
    const parent = this.parent(shape);
    const oldIndex = parent.reorderChild(shape, front);
    return { parent, oldIndex };
  }
}
