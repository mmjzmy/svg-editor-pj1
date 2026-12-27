import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../domain/SvgDocument.js';
import { Shape } from '../domain/Shape.js';

/**
 * Incremental DeleteCommand (Lecture 08: DeleteShapeCommand):
 * Stores both the removed Shape object reference AND its original parent + z-order index.
 */
export class DeleteCommand extends EditCommand {
  #deleted?: Shape;
  #parentId?: string;
  #index = 0;

  constructor(private readonly id: string) { super(); }

  override execute(document: SvgDocument): SvgDocument {
    const { shape, parent, index } = document.deleteWithLocation(this.id);
    this.#deleted = shape;
    this.#parentId = parent === document.root ? undefined : parent.id;
    this.#index = index;
    this.setDescription(`${shape.label} deleted`);
    return document;
  }

  override undo(document: SvgDocument): SvgDocument {
    if (!this.#deleted) throw new Error('command has not executed');
    const parent = this.#parentId === undefined ? document.root : document.container(this.#parentId);
    document.add(this.#deleted, parent, this.#index);
    return document;
  }

  override redo(document: SvgDocument): SvgDocument {
    if (!this.#deleted) throw new Error('command has not executed');
    const { shape, index } = document.deleteWithLocation(this.id);
    this.#deleted = shape;
    this.#index = index;
    return document;
  }
}
