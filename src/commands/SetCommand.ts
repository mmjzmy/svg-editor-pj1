import { SnapshotEditCommand } from './SnapshotEditCommand.js';
import { SvgDocument } from '../domain/SvgDocument.js';
import { DefaultAttributeHandler } from '../domain/DefaultAttributeHandler.js';
import type { AttributeHandler } from '../domain/ExtensionPoints.js';

/**
 * Strategy Pattern + Transactional Snapshot Command (Lectures 08 & 11):
 * Always delegates attribute mutation to an AttributeHandler strategy
 * (falling back to DefaultAttributeHandler instead of inline if/else branching).
 */
export class SetCommand extends SnapshotEditCommand {
  static readonly #defaultStrategy: AttributeHandler = new DefaultAttributeHandler();
  #handler: AttributeHandler = SetCommand.#defaultStrategy;
  #before?: string;

  constructor(
    private readonly id: string,
    private readonly attribute: string,
    private readonly value: string,
    private readonly handlers: AttributeHandler[] = [],
  ) { super(); }

  protected override apply(document: SvgDocument): string {
    const shape = document.find(this.id);
    const handler = this.handlers.find(candidate => candidate.handles(shape, this.attribute))
      ?? SetCommand.#defaultStrategy;
    this.#handler = handler;
    this.#before = handler.capture?.(shape, this.attribute)
      ?? SetCommand.#defaultStrategy.capture?.(shape, this.attribute);
    handler.apply(shape, this.value, this.attribute);
    return handler.describeApply?.(shape, this.attribute, this.value)
      ?? `${shape.label} updated: ${this.attribute}=${JSON.stringify(this.value)}`;
  }

  override undoDescription(document: SvgDocument): string {
    const shape = document.find(this.id);
    return this.#handler.describeUndo?.(shape, this.attribute, this.#before)
      ?? `undone: ${this.description}`;
  }

  override redoDescription(document: SvgDocument): string {
    const shape = document.find(this.id);
    return this.#handler.describeApply?.(shape, this.attribute, this.value)
      ?? `redone: ${this.description}`;
  }
}
