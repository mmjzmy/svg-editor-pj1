import type { SvgDocument } from '../../src/domain/SvgDocument.js';
import type { Shape } from '../../src/domain/Shape.js';
import type { EditorEvent, EditorObserver, PluginModule, TreeDecorator, TreeDecoratorContext } from '../../src/plugin/api.js';

/**
 * ConcreteObserver (Observer Pattern, Lecture 04) + TreeDecorator rule (Lecture 05):
 * Explicitly implements EditorObserver to snapshot baseline content on init/read/save.
 * Instance-scoped state ensures multiple editors remain isolated.
 */
export class ModifiedStarDecorator implements TreeDecorator, EditorObserver {
  readonly name = 'modified-star';
  #baseline = new Map<string, string>();
  #rootBaseline = '';

  update(event: EditorEvent): void {
    if (event.type === 'save' || event.type === 'read' || event.type === 'init') {
      this.snapshot(event.document);
    }
  }

  snapshot(document: SvgDocument): void {
    this.#baseline.clear();
    for (const shape of document) this.#baseline.set(shape.id, this.signature(shape));
    this.#rootBaseline = this.rootSignature(document);
  }

  decorate(shape: Shape, line: string, context: TreeDecoratorContext): string {
    const saved = context.isRoot ? this.#rootBaseline : this.#baseline.get(shape.id);
    const current = context.isRoot ? this.rootSignature(context.document) : this.signature(shape);
    return saved === current ? line : `${line} *`;
  }

  private signature(shape: Shape): string {
    const attributes = Object.entries(shape.attributes).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    return JSON.stringify([shape.tag, shape.id, attributes, shape.textContent ?? null,
      shape.children.map(child => this.signature(child))]);
  }

  private rootSignature(document: SvgDocument): string {
    const attributes = Object.entries(document.rootAttributes).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    return JSON.stringify([document.width, document.height, attributes, this.signature(document.root)]);
  }
}

const module: PluginModule = {
  manifest: { name: 'tree-star', decorators: ['modified-star'] },
  activate(ctx) {
    const decorator = new ModifiedStarDecorator();
    ctx.tree.register(decorator);
    const editor = ctx.editor;
    if (!editor) return;
    if (editor.hasDocument) decorator.snapshot(editor.document);
    editor.attach(decorator);
  },
};

export default module;
