import { EditCommand } from './EditCommand.js';
import { SvgDocument } from '../domain/SvgDocument.js';

/**
 * Invoker / CommandExecutor (Lecture 08):
 * Manages the dual undo/redo stacks and IO history barrier without knowing
 * concrete command or shape types.
 */
export class CommandHistory {
  #undo: EditCommand[] = [];
  #redo: EditCommand[] = [];
  #ioBarrier = true;

  execute(command: EditCommand, document: SvgDocument): SvgDocument {
    const result = command.execute(document);
    this.#undo.push(command);
    this.#redo = [];
    this.#ioBarrier = false;
    return result;
  }

  undo(current: SvgDocument): { document: SvgDocument; message: string } {
    this.checkBarrier();
    const command = this.#undo.at(-1);
    if (!command) throw new Error('nothing to undo');
    const document = command.undo(current);
    this.#undo.pop();
    this.#redo.push(command);
    return { document, message: command.undoDescription(document) };
  }

  redo(current: SvgDocument): { document: SvgDocument; message: string } {
    this.checkBarrier();
    const command = this.#redo.at(-1);
    if (!command) throw new Error('nothing to redo');
    const document = command.redo(current);
    this.#redo.pop();
    this.#undo.push(command);
    return { document, message: command.redoDescription(document) };
  }

  blockAfterIo(): void {
    this.#undo = [];
    this.#redo = [];
    this.#ioBarrier = true;
  }

  private checkBarrier(): void {
    if (this.#ioBarrier) throw new Error('undo not allowed after io command');
  }
}
