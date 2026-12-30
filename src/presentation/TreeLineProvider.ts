import type { Shape } from '../domain/Shape.js';
import type { TreeDecoratorContext } from '../domain/ExtensionPoints.js';

/**
 * Decorator Pattern — Component (Lecture 05, modeled on Eclipse ILabelProvider):
 * Uniform lightweight interface shared by the base line renderer and all decorators.
 */
export interface TreeLineProvider {
  formatLine(shape: Shape, context: TreeDecoratorContext): string;
}
