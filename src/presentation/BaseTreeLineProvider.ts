import type { Shape } from '../domain/Shape.js';
import type { TreeDecoratorContext } from '../domain/ExtensionPoints.js';
import type { TreeLineProvider } from './TreeLineProvider.js';

/**
 * Decorator Pattern — ConcreteComponent (Lecture 05):
 * Produces the plain undecorated tree row; knows nothing about plugins or labels.
 */
export class BaseTreeLineProvider implements TreeLineProvider {
  formatLine(shape: Shape, context: TreeDecoratorContext): string {
    return context.isRoot
      ? `svg (${context.document.width}x${context.document.height})`
      : shape.summary();
  }
}
