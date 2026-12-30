import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../domain/SvgDocument.js';

/** Incremental ZOrderCommand (Lecture 08): O(1) undo/redo by recording original child index. */
export class ZOrderCommand extends EditCommand {
  #parentId?: string;
  #oldIndex?: number;

  constructor(private readonly id: string, private readonly front: boolean) { super(); }

  override execute(document: SvgDocument): SvgDocument {
    const { parent, oldIndex } = document.reorderWithIndex(this.id, this.front);
    this.#parentId = parent === document.root ? undefined : parent.id;
    this.#oldIndex = oldIndex;
    this.setDescription(`${document.find(this.id).label} moved to ${this.front ? 'front' : 'back'}`);
    return document;
  }

  override undo(document: SvgDocument): SvgDocument {
    if (this.#oldIndex === undefined) throw new Error('command has not executed');
    const shape = document.find(this.id);
    const parent = this.#parentId === undefined ? document.root : document.container(this.#parentId);
    parent.moveChildToIndex(shape, this.#oldIndex);
    return document;
  }

  override redo(document: SvgDocument): SvgDocument {
    if (this.#oldIndex === undefined) throw new Error('command has not executed');
    document.reorderWithIndex(this.id, this.front);
    return document;
  }
}
