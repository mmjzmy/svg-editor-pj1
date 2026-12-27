import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../domain/SvgDocument.js';

/** Incremental AddToCommand (Lecture 08): O(1) undo/redo by recording former parent & index. */
export class AddToCommand extends EditCommand {
  #oldParentId?: string;
  #oldIndex?: number;

  constructor(private readonly groupId: string, private readonly id: string) { super(); }

  override execute(document: SvgDocument): SvgDocument {
    const { oldParent, oldIndex } = document.addTo(this.groupId, this.id);
    this.#oldParentId = oldParent === document.root ? undefined : oldParent.id;
    this.#oldIndex = oldIndex;
    this.setDescription(`${document.find(this.id).label} moved into g#${this.groupId}`);
    return document;
  }

  override undo(document: SvgDocument): SvgDocument {
    if (this.#oldIndex === undefined) throw new Error('command has not executed');
    const shape = document.find(this.id);
    const currentParent = document.parent(shape);
    const oldParent = this.#oldParentId === undefined ? document.root : document.container(this.#oldParentId);
    currentParent.remove(shape);
    oldParent.insert(shape, this.#oldIndex);
    return document;
  }

  override redo(document: SvgDocument): SvgDocument {
    if (this.#oldIndex === undefined) throw new Error('command has not executed');
    document.addTo(this.groupId, this.id);
    return document;
  }
}
