import type { Editor } from '../../src/application/Editor.js';
import type { Shape } from '../../src/domain/Shape.js';
import type { Group } from '../../src/domain/Group.js';
import type { CommandPlugin, PluginModule, ShapeVisitor } from '../../src/plugin/api.js';

/**
 * ConcreteVisitor (Visitor Pattern, Lecture 03):
 * Counts leaves by tag and containers via double dispatch, with zero `tag === 'g'`
 * or `instanceof` branching. Works automatically for future Shape & Container plugins.
 */
export class StatsVisitor implements ShapeVisitor {
  readonly #counts = new Map<string, number>();
  #containers = 0;

  visitLeaf(shape: Shape): void {
    this.#counts.set(shape.tag, (this.#counts.get(shape.tag) ?? 0) + 1);
  }

  visitContainer(_group: Group): void {
    this.#containers++;
  }

  format(): string {
    const text = [...this.#counts].map(([tag, count]) => `${tag}: ${count}`).join('  ');
    const total = [...this.#counts.values()].reduce((sum, count) => sum + count, 0);
    return `${text}${text ? '  ' : ''}(total ${total}, containers ${this.#containers})`;
  }
}

export class StatsCommand implements CommandPlugin {
  readonly name = 'stats';
  readonly usage = 'stats';

  execute(editor: Editor): string {
    const visitor = new StatsVisitor();
    editor.document.accept(visitor);
    return visitor.format();
  }
}

const module: PluginModule = {
  manifest: { name: 'stats', commands: ['stats'] },
  activate(ctx) {
    ctx.commands.register(new StatsCommand());
  },
};

export default module;
