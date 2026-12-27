import type { Shape } from './Shape.js';
import type { ShapeProvider } from './ExtensionPoints.js';
import { builtInShapeProviders } from './BuiltInShapeProviders.js';

/**
 * Factory / Registry dispatcher (OCP & DIP, Lectures 13-14):
 * Knows only the abstract ShapeProvider contract. Concrete built-in shape
 * definitions are separated into BuiltInShapeProviders.ts.
 */
export class ShapeFactory {
  readonly #definitions = new Map<string, ShapeProvider>();

  constructor(providers: readonly ShapeProvider[] = builtInShapeProviders()) {
    for (const provider of providers) this.register(provider);
  }

  /** Creates an empty factory with zero pre-registered shapes for micro-kernel or isolated testing. */
  static empty(): ShapeFactory {
    return new ShapeFactory([]);
  }

  register(provider: ShapeProvider): void {
    if (this.#definitions.has(provider.name)) throw new Error(`duplicate registration: shapes/${provider.name}`);
    this.#definitions.set(provider.name, provider);
  }

  has(type: string): boolean { return this.#definitions.has(type); }

  snapshot(): ReadonlyMap<string, ShapeProvider> { return new Map(this.#definitions); }

  restore(snapshot: ReadonlyMap<string, ShapeProvider>): void {
    this.#definitions.clear();
    for (const [name, definition] of snapshot) this.#definitions.set(name, definition);
  }

  create(type: string, id: string, params: string[]): Shape {
    return this.definition(type).create(id, params);
  }

  fromAttributes(type: string, id: string, attributes: Record<string, string>, content: string): Shape {
    const provider = this.definition(type);
    if (!provider.fromAttributes) throw new Error(`shape type ${type} does not support readback`);
    return provider.fromAttributes(id, attributes, content);
  }

  private definition(type: string): ShapeProvider {
    const definition = this.#definitions.get(type);
    if (!definition) throw new Error(`unknown shape type: ${type} (is the plugin loaded?)`);
    return definition;
  }
}
