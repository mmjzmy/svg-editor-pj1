import type { Shape } from './Shape.js';
import type { AttributeHandler } from './ExtensionPoints.js';

/**
 * Strategy Pattern (Lecture 11):
 * Concrete default strategy delegating standard attribute edits to `Shape.setAttribute()`.
 * Eliminates `if (handler) ... else ...` special-case branching in `SetCommand`.
 */
export class DefaultAttributeHandler implements AttributeHandler {
  readonly name = 'default-attribute';

  handles(_shape: Shape, _attr: string): boolean {
    return true;
  }

  capture(shape: Shape, attr: string): string | undefined {
    if (attr === 'text') return shape.textContent ?? '';
    return shape.attributes[attr] ?? '';
  }

  apply(shape: Shape, value: string, attr?: string): void {
    if (attr === undefined) throw new Error('attribute name required');
    shape.setAttribute(attr, value);
  }
}
