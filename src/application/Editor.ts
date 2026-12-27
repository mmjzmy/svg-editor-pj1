import { SvgDocument } from '../domain/SvgDocument.js';
import { EditCommand } from '../commands/EditCommand.js';
import { CommandHistory } from '../commands/CommandHistory.js';
import type { DocumentStorage } from './DocumentStorage.js';
import type { EditorEvent, EditorEventType, EditorObserver, EditorSubject } from './EditorObserver.js';

export type { EditorEvent, EditorEventType, EditorObserver, EditorSubject } from './EditorObserver.js';

/**
 * ConcreteSubject (Observer Pattern, Lecture 04) & Application Controller (GRASP, Lecture 24).
 * Notifies attached EditorObservers with Best-Effort exception isolation so a faulty
 * observer cannot corrupt committed document state or starve subsequent observers.
 */
export class Editor implements EditorSubject {
  #document?: SvgDocument;
  #path?: string;
  readonly #history = new CommandHistory();
  readonly #observers = new Set<EditorObserver>();

  constructor(
    private readonly storage: DocumentStorage,
    private readonly onObserverError?: (error: unknown, observer: EditorObserver) => void,
  ) {}

  /** Read-only use by presentation. Mutations go through execute or document use cases. */
  get document(): SvgDocument {
    if (!this.#document) throw new Error("no document. use 'init' or 'read' first");
    return this.#document;
  }
  get hasDocument(): boolean { return this.#document !== undefined; }

  /** Attach an explicit EditorObserver (GoF Subject.attach). */
  attach(observer: EditorObserver): void {
    this.#observers.add(observer);
  }

  /** Detach an EditorObserver (GoF Subject.detach) to prevent Lapsed Listener leaks. */
  detach(observer: EditorObserver): void {
    this.#observers.delete(observer);
  }

  /** Convenience functional subscription adapter built on top of attach/detach. */
  on(listener: (event: EditorEvent) => void): () => void {
    const observer: EditorObserver = { update: listener };
    this.attach(observer);
    return () => { this.detach(observer); };
  }

  init(width = 800, height = 600): string {
    const candidate = new SvgDocument(width, height);
    this.#document = candidate; this.#path = undefined; this.#history.blockAfterIo();
    this.#notify('init');
    return `canvas ${width}x${height} created`;
  }
  async read(path: string): Promise<string> {
    const loaded = await this.storage.read(path);
    this.#document = loaded.document; this.#path = path; this.#history.blockAfterIo();
    this.#notify('read');
    return [...loaded.warnings, `read ${path} (${loaded.document.shapes.length} elements)`].join('\n');
  }
  async save(path = this.#path): Promise<string> {
    const document = this.document;
    if (path === undefined) throw new Error('no file path. use save <file.svg>');
    await this.storage.write(path, document);
    this.#path = path; this.#history.blockAfterIo();
    this.#notify('save');
    return `saved to ${path} (${document.shapes.length} elements)`;
  }
  canvas(width?: number, height?: number): string {
    const document = this.document;
    if (width !== undefined && height !== undefined) {
      const candidate = document.clone(); candidate.resize(width, height);
      this.#document = candidate; this.#history.blockAfterIo();
      this.#notify('canvas');
    }
    return `canvas ${this.document.width}x${this.document.height}`;
  }
  execute(command: EditCommand): string {
    this.#document = this.#history.execute(command, this.document);
    this.#notify('edit');
    return command.description;
  }
  undo(): string {
    const result = this.#history.undo(this.document);
    this.#document = result.document;
    this.#notify('undo');
    return result.message;
  }
  redo(): string {
    const result = this.#history.redo(this.document);
    this.#document = result.document;
    this.#notify('redo');
    return result.message;
  }

  /** Best-Effort notification loop (Lecture 04): snapshots observer list & isolates single-observer faults. */
  #notify(type: EditorEventType): void {
    const event: EditorEvent = { type, document: this.document };
    for (const observer of [...this.#observers]) {
      try {
        observer.update(event);
      } catch (error) {
        this.onObserverError?.(error, observer);
      }
    }
  }
}
