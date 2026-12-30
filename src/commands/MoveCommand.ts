import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../domain/SvgDocument.js';
import type { GeometrySnapshot } from '../domain/Shape.js';

/**
 * Incremental MoveCommand (Lecture 08: MoveShapeCommand):
 * Captures only the affected target subtree's local geometry (avoiding both
 * floating-point drift and full-document cloning).
 */
export class MoveCommand extends EditCommand {
  #before?: GeometrySnapshot;
  #after?: GeometrySnapshot;

  constructor(
    private readonly id: string,
    private readonly dx: number,
    private readonly dy: number,
  ) { super(); }

  override execute(document: SvgDocument): SvgDocument {
    const shape = document.find(this.id);
    // Validate atomically on the target subtree only before mutating live state.
    shape.clone().move(this.dx, this.dy);
    this.#before = shape.captureGeometry();
    shape.move(this.dx, this.dy);
    this.#after = shape.captureGeometry();
    this.setDescription(`${shape.label} moved by (${this.dx},${this.dy})`);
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

  override undoDescription(document: SvgDocument): string {
    const shape = document.find(this.id);
    return `${shape.label} moved back by (${-this.dx},${-this.dy})`;
  }

  override redoDescription(document: SvgDocument): string {
    const shape = document.find(this.id);
    return `${shape.label} moved by (${this.dx},${this.dy})`;
  }
}
