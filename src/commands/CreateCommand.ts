import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../domain/SvgDocument.js';
import { Shape } from '../domain/Shape.js';
import { ShapeFactory } from '../domain/ShapeFactory.js';

/** Incremental CreateCommand (Lecture 08: AddShapeCommand — zero full-document clone). */
export class CreateCommand extends EditCommand {
  #created?: Shape;
  #index?: number;

  constructor(
    private readonly factory: ShapeFactory,
    private readonly type: string,
    private readonly id: string,
    private readonly params: string[],
    private readonly parentId?: string,
  ) { super(); }

  override execute(document: SvgDocument): SvgDocument {
    document.assertAvailable(this.id);
    const parent = this.parentId === undefined ? document.root : document.container(this.parentId);
    const shape = this.factory.create(this.type, this.id, this.params);
    document.add(shape, parent);
    this.#created = shape;
    this.#index = parent.children.length - 1;
    this.setDescription(`${shape.creationSummary()}${this.parentId === undefined ? '' : ` in ${parent.label}`}`);
    return document;
  }

  override undo(document: SvgDocument): SvgDocument {
    if (!this.#created) throw new Error('command has not executed');
    const deleted = document.deleteWithLocation(this.id);
    this.#created = deleted.shape;
    this.#index = deleted.index;
    return document;
  }

  override redo(document: SvgDocument): SvgDocument {
    if (!this.#created) throw new Error('command has not executed');
    const parent = this.parentId === undefined ? document.root : document.container(this.parentId);
    document.add(this.#created, parent, this.#index);
    return document;
  }
}
