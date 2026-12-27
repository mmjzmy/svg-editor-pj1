import type { Shape } from './Shape.js';
import type { Group } from './Group.js';

/**
 * Visitor Pattern (Lecture 03):
 * Separates traversal/analysis operations from the shape tree via double dispatch
 * (`shape.accept(visitor)` -> `visitor.visitLeaf(this)` / `visitor.visitContainer(this)`).
 *
 * Because the plugin architecture allows adding new concrete Shape types at runtime,
 * the Visitor interface dispatches on the *stable* structural roles (Leaf vs Container)
 * rather than hardcoding every concrete shape class, preserving OCP for both axes.
 */
export interface ShapeVisitor {
  visitLeaf(shape: Shape): void;
  visitContainer(group: Group): void;
}
