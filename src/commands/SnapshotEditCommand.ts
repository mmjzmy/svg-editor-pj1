import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../domain/SvgDocument.js';

/**
 * Command + Memento (Lecture 08):
 * Reserved specifically for complex multi-node structural reorganizations (Group/Ungroup)
 * and extensible plugin AttributeHandlers (SetCommand) where partial mutation rollback
 * requires document-level transactional isolation.
 */
export abstract class SnapshotEditCommand extends EditCommand {
  #before?: SvgDocument;
  #after?: SvgDocument;

  protected abstract apply(document: SvgDocument): string;

  override execute(document: SvgDocument): SvgDocument {
    const candidate = document.clone();
    const description = this.apply(candidate);
    this.#before = document.clone();
    this.#after = candidate.clone();
    this.setDescription(description);
    return candidate;
  }

  override undo(_document: SvgDocument): SvgDocument {
    if (!this.#before) throw new Error('command has not executed');
    return this.#before.clone();
  }

  override redo(_document: SvgDocument): SvgDocument {
    if (!this.#after) throw new Error('command has not executed');
    return this.#after.clone();
  }
}
