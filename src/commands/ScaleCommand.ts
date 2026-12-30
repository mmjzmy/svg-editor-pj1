import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../domain/SvgDocument.js';
import type { GeometrySnapshot } from '../domain/Shape.js';

/**
 * Incremental ScaleCommand (Lecture 08):
 * Pre-validates scaling on the affected subtree clone (atomic on numeric overflow),
 * then records only local geometry snapshots so undo has zero floating-point drift
 * and zero full-document cloning.
 */
export class ScaleCommand extends EditCommand {
  #before?: GeometrySnapshot;
  #after?: GeometrySnapshot;

  constructor(
    private readonly id: string,
    private readonly factor: number,
  ) { super(); }

  override execute(document: SvgDocument): SvgDocument {
    const shape = document.find(this.id);
    shape.clone().scale(this.factor);
    this.#before = shape.captureGeometry();
    shape.scale(this.factor);
    this.#after = shape.captureGeometry();
    this.setDescription(`${shape.label} scaled by ${this.factor}`);
    return document;
  }

  override undo(document: SvgDocument): SvgDocument {
    if (!this.#before) throw new Error('command has not executed');
    document.find(this.id).restoreGeometry(this.#before);
    return document;
  }

  override redo(document: SvgDocument): SvgDocument {
    if (!this.#after) throw new Error('command has not executed');
    document.find(this.id).restoreGeometry(this.#after);
    return document;
  }
}
