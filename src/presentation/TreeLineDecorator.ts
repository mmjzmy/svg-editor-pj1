import type { Shape } from '../domain/Shape.js';
import type { TreeDecoratorContext } from '../domain/ExtensionPoints.js';
import type { TreeLineProvider } from './TreeLineProvider.js';

/**
 * Decorator Pattern — Abstract Decorator (Lecture 05):
 * Conforms to TreeLineProvider (is-a) AND holds an upstream TreeLineProvider (has-a),
 * forwarding formatLine() so decorators can be recursively nested to arbitrary depth.
 */
export abstract class TreeLineDecorator implements TreeLineProvider {
  constructor(protected readonly component: TreeLineProvider) {}

  formatLine(shape: Shape, context: TreeDecoratorContext): string {
    return this.component.formatLine(shape, context);
  }
}
