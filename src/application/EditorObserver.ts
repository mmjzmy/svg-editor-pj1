import type { SvgDocument } from '../domain/SvgDocument.js';

export type EditorEventType = 'init' | 'read' | 'save' | 'edit' | 'undo' | 'redo' | 'canvas';

export interface EditorEvent {
  readonly type: EditorEventType;
  readonly document: SvgDocument;
}

/**
 * Observer Pattern (Lecture 04):
 * Interface owned by the stable publisher package (application) so downstream
 * plugins depend inward on this abstraction (DIP cross-package inversion).
 */
export interface EditorObserver {
  update(event: EditorEvent): void;
}

/** Subject contract exposing attach/detach lifecycle to avoid Lapsed Listener leaks. */
export interface EditorSubject {
  attach(observer: EditorObserver): void;
  detach(observer: EditorObserver): void;
}
