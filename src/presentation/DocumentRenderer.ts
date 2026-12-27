import { SvgDocument } from '../domain/SvgDocument.js';
import { Shape } from '../domain/Shape.js';
import type { TreeDecorator } from '../domain/ExtensionPoints.js';
import type { TreeLineProvider } from './TreeLineProvider.js';
import { BaseTreeLineProvider } from './BaseTreeLineProvider.js';
import { RuleTreeLineDecorator } from './RuleTreeLineDecorator.js';

export class DocumentRenderer {
  tree(document: SvgDocument, id?: string, decorators: readonly TreeDecorator[] = []): string {
    // Assemble recursive GoF Decorator stack: new RuleN(...new Rule1(new BaseTreeLineProvider()))
    let provider: TreeLineProvider = new BaseTreeLineProvider();
    for (const rule of decorators) {
      provider = new RuleTreeLineDecorator(provider, rule);
    }

    const lines: string[] = [];
    const branch = (shape: Shape, prefix: string, last: boolean): void => {
      const text = provider.formatLine(shape, { document, isRoot: false });
      lines.push(`${prefix}${last ? '└── ' : '├── '}${text}`);
      shape.children.forEach((child, index, children) => branch(child, `${prefix}${last ? '    ' : '│   '}`, index === children.length - 1));
    };
    if (id !== undefined) {
      const shape = document.find(id);
      lines.push(provider.formatLine(shape, { document, isRoot: false }));
      shape.children.forEach((child, index, children) => branch(child, '', index === children.length - 1));
    } else {
      lines.push(provider.formatLine(document.root, { document, isRoot: true }));
      document.root.children.forEach((child, index, children) => branch(child, '', index === children.length - 1));
    }
    return lines.join('\n');
  }

  show(document: SvgDocument, id: string): string {
    const shape = document.find(id); const parent = document.parent(shape);
    const lines = [`${shape.label}  parent=${parent === document.root ? 'svg' : parent.label}`];
    for (const [key, value] of Object.entries(shape.attributes)) {
      if (key !== 'id') lines.push(`  ${key}=${JSON.stringify(value)}`);
    }
    if (shape.textContent !== undefined) lines.push(`  text=${JSON.stringify(shape.textContent)}`);
    return lines.join('\n');
  }
}
