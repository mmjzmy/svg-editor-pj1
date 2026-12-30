import type { Shape } from './Shape.js';

/**
 * Iterator Pattern (Lecture 07):
 * Lazily traverses a Shape tree in pre-order using an explicit stack,
 * without materializing a full-document array copy.
 * Supports short-circuit early termination and multiple concurrent iterators.
 */
export class ShapeIterator implements IterableIterator<Shape> {
  readonly #stack: Iterator<Shape>[];

  constructor(rootIterator: Iterator<Shape>) {
    this.#stack = [rootIterator];
  }

  [Symbol.iterator](): IterableIterator<Shape> {
    return this;
  }

  next(): IteratorResult<Shape> {
    while (this.#stack.length > 0) {
      const current = this.#stack[this.#stack.length - 1]!;
      const step = current.next();
      if (step.done) {
        this.#stack.pop();
        continue;
      }
      const shape = step.value;
      const children = shape.childIterator();
      this.#stack.push(children);
      return { value: shape, done: false };
    }
    return { value: undefined, done: true };
  }
}
