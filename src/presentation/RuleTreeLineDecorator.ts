import type { Shape } from '../domain/Shape.js';
import type { TreeDecorator, TreeDecoratorContext } from '../domain/ExtensionPoints.js';
import type { TreeLineProvider } from './TreeLineProvider.js';
import { TreeLineDecorator } from './TreeLineDecorator.js';

/**
 * Decorator Pattern — ConcreteDecorator (Lecture 05, modeled on Eclipse DecoratingLabelProvider):
 * Wraps an upstream TreeLineProvider and applies one TreeDecorator rule after forwarding.
 */
export class RuleTreeLineDecorator extends TreeLineDecorator {
  constructor(component: TreeLineProvider, private readonly rule: TreeDecorator) {
    super(component);
  }

  override formatLine(shape: Shape, context: TreeDecoratorContext): string {
    const upstream = super.formatLine(shape, context);
    return this.rule.decorate(shape, upstream, context);
  }
}
