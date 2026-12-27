import { SvgDocument } from '../domain/SvgDocument.js';

/**
 * Command Pattern (Lecture 08):
 * Abstract Command defining the unified execute / undo / redo contract.
 *
 * Simple reversible edits implement incremental undo/redo directly with minimal
 * local state (zero full-document cloning), while multi-node / untrusted-handler
 * transactions extend SnapshotEditCommand (Command + Memento).
 */
export abstract class EditCommand {
  #description = '';

  abstract execute(document: SvgDocument): SvgDocument;
  abstract undo(document: SvgDocument): SvgDocument;
  abstract redo(document: SvgDocument): SvgDocument;

  get description(): string { return this.#description; }
  protected setDescription(text: string): void { this.#description = text; }

  /** Message after undo; commands may override with domain-specific wording. */
  undoDescription(_document: SvgDocument): string { return `undone: ${this.description}`; }

  /** Message after redo; commands may override with domain-specific wording. */
  redoDescription(_document: SvgDocument): string { return `redone: ${this.description}`; }
}
