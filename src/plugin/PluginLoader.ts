import { existsSync } from 'node:fs';
import { readFile as readFileAsync } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Editor, EditorEvent, EditorObserver } from '../application/Editor.js';
import type { AttributeHandler, CommandPlugin, PluginContext, PluginContributes, PluginModule, ShapeProvider, TreeDecorator } from './api.js';
import { PluginRegistry } from './Registry.js';
import { ShapeFactory } from '../domain/ShapeFactory.js';

export type PluginSpec = {
  module: string;
  enabled?: boolean;
  options?: Record<string, unknown>;
};

type PackageMeta = {
  readonly name?: string;
  readonly contributes?: PluginContributes;
};

const CATEGORIES = ['shapes', 'commands', 'decorators', 'attributes'] as const;
type Category = typeof CATEGORIES[number];
type Registered = Record<Category, string[]>;

const requireFromHere = createRequire(import.meta.url);

/**
 * Assembly-side loader using Staged Registration (Lecture 04/08/14):
 * - Collects all registrations into isolated staging buffers during activate()
 *   instead of mutating live tables prematurely.
 * - Tracks EditorObserver subscriptions so failed activations automatically detach
 *   all listeners (preventing Lapsed Listener leaks).
 * - Publishes atomically only after activation succeeds and contributes match.
 */
export class PluginLoader {
  constructor(
    private readonly factory: ShapeFactory,
    private readonly registry: PluginRegistry,
    private readonly editor?: Editor,
  ) {}

  async loadConfig(path: string): Promise<string[]> {
    let raw: unknown;
    try {
      raw = JSON.parse(await readFileAsync(path, 'utf8')) as unknown;
    } catch {
      return ['error: invalid plugin config'];
    }
    const specs = this.parseConfig(raw);
    if (!specs) return ['error: invalid plugin config'];
    const result: string[] = [];
    for (const spec of specs) {
      if (spec.enabled === false) continue;
      result.push(...await this.load(spec, dirname(resolve(path))));
    }
    return result;
  }

  async load(spec: PluginSpec, base = process.cwd()): Promise<string[]> {
    const target = this.targetOf(spec.module, base);
    if (target === undefined) return [`error: plugin not found: ${spec.module}`];
    let mod: PluginModule;
    try {
      mod = (await import(target)).default as PluginModule;
    } catch (error) {
      return [`error: plugin failed to load: ${spec.module} (${message(error)})`];
    }
    if (!mod) return [`error: plugin has no default export: ${spec.module}`];
    return this.activateModule(mod, spec, await this.packageMetaOf(spec.module, target));
  }

  /** Code assembly path: activate an already-imported module through the same staged validation. */
  async loadModule(mod: PluginModule, label: string, options?: Record<string, unknown>): Promise<string[]> {
    return this.activateModule(mod, { module: label, options });
  }

  private async activateModule(mod: PluginModule, spec: PluginSpec, meta?: PackageMeta): Promise<string[]> {
    const name = meta?.name ?? mod.manifest?.name ?? spec.module;
    const stagedShapes: ShapeProvider[] = [];
    const stagedCommands: CommandPlugin[] = [];
    const stagedDecorators: TreeDecorator[] = [];
    const stagedAttributes: AttributeHandler[] = [];
    const registered: Registered = { shapes: [], commands: [], decorators: [], attributes: [] };
    const cleanups: Array<() => void> = [];
    let closed = false;

    const assertOpen = (): void => {
      if (closed) throw new Error(`plugin context already closed: ${name}`);
    };

    const scopedEditor = this.editor ? this.wrapEditor(this.editor, cleanups) : undefined;

    const context: PluginContext = {
      factory: {
        register: provider => {
          assertOpen();
          if (this.factory.has(provider.name) || stagedShapes.some(p => p.name === provider.name)) {
            throw new Error(`duplicate registration: shapes/${provider.name}`);
          }
          stagedShapes.push(provider);
          registered.shapes.push(provider.name);
        },
      },
      commands: {
        register: command => {
          assertOpen();
          if (this.registry.commands.has(command.name) || stagedCommands.some(c => c.name === command.name)) {
            throw new Error(`duplicate registration: commands/${command.name}`);
          }
          stagedCommands.push(command);
          registered.commands.push(command.name);
        },
      },
      tree: {
        register: decorator => {
          assertOpen();
          if (this.registry.decorators.some(d => d.name === decorator.name) || stagedDecorators.some(d => d.name === decorator.name)) {
            throw new Error(`duplicate registration: decorators/${decorator.name}`);
          }
          stagedDecorators.push(decorator);
          registered.decorators.push(decorator.name);
        },
      },
      attributes: {
        register: handler => {
          assertOpen();
          if (this.registry.attributes.some(h => h.name === handler.name) || stagedAttributes.some(h => h.name === handler.name)) {
            throw new Error(`duplicate registration: attributes/${handler.name}`);
          }
          stagedAttributes.push(handler);
          registered.attributes.push(handler.name);
        },
      },
      editor: scopedEditor,
    };

    const detachAll = (): void => {
      for (const unsubscribe of cleanups) unsubscribe();
      cleanups.length = 0;
    };

    try {
      await mod.activate(context, spec.options);
    } catch (error) {
      closed = true;
      detachAll();
      const reason = message(error);
      if (reason.startsWith('duplicate registration: ')) return [`error: ${reason}`];
      return [`error: plugin failed to activate: ${name} (${reason})`];
    }

    closed = true;
    const declared = meta?.contributes ?? contributesOf(mod);
    if (!sameContributes(declared, registered)) {
      detachAll();
      return [`error: plugin manifest mismatch: ${name} (declared: ${format(declared)}; registered: ${format(registered)})`];
    }

    // Atomic commit to live registries after all checks pass.
    for (const provider of stagedShapes) this.factory.register(provider);
    for (const command of stagedCommands) this.registry.registerCommand(command);
    for (const decorator of stagedDecorators) this.registry.registerDecorator(decorator);
    for (const handler of stagedAttributes) this.registry.registerAttribute(handler);
    return [];
  }

  /** Wraps Editor subscription methods so failed plugin activations detach all registered observers. */
  private wrapEditor(editor: Editor, cleanups: Array<() => void>): Editor {
    return new Proxy(editor, {
      get(target, prop) {
        if (prop === 'attach') {
          return (observer: EditorObserver): void => {
            target.attach(observer);
            cleanups.push(() => target.detach(observer));
          };
        }
        if (prop === 'on') {
          return (listener: (event: EditorEvent) => void): (() => void) => {
            const unsubscribe = target.on(listener);
            cleanups.push(unsubscribe);
            return unsubscribe;
          };
        }
        const value = Reflect.get(target, prop, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  }

  private async packageMetaOf(spec: string, target: string): Promise<PackageMeta | undefined> {
    let file: string | undefined;
    if (target.startsWith('file://')) {
      try { file = fileURLToPath(target); } catch { return undefined; }
    } else if (!target.startsWith('data:') && !target.startsWith('http:')) {
      try { file = requireFromHere.resolve(spec); } catch { return undefined; }
    }
    if (!file) return undefined;
    let dir = dirname(file);
    while (true) {
      const pkg = join(dir, 'package.json');
      if (existsSync(pkg)) {
        try {
          const raw = JSON.parse(await readFileAsync(pkg, 'utf8')) as { name?: unknown; contributes?: unknown };
          return {
            name: typeof raw.name === 'string' ? raw.name : undefined,
            contributes: isContributes(raw.contributes) ? raw.contributes : undefined,
          };
        } catch {
          return undefined;
        }
      }
      const parent = dirname(dir);
      if (parent === dir) return undefined;
      dir = parent;
    }
  }

  private targetOf(spec: string, base: string): string | undefined {
    if (spec.startsWith('data:') || spec.startsWith('http:')) return spec;
    if (spec.startsWith('.')) {
      const path = resolve(base, spec);
      if (!existsSync(path)) return undefined;
      return pathToFileURL(path).href;
    }
    if (spec.startsWith('file://')) {
      try {
        const path = fileURLToPath(spec);
        return existsSync(path) ? spec : undefined;
      } catch {
        return undefined;
      }
    }
    try {
      requireFromHere.resolve(spec);
      return spec;
    } catch {
      return undefined;
    }
  }

  private parseConfig(raw: unknown): PluginSpec[] | undefined {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const plugins = (raw as { plugins?: unknown }).plugins;
    if (!Array.isArray(plugins)) return undefined;
    const specs: PluginSpec[] = [];
    for (const item of plugins) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return undefined;
      const record = item as Record<string, unknown>;
      if (typeof record.module !== 'string' || !record.module) return undefined;
      if (record.enabled !== undefined && typeof record.enabled !== 'boolean') return undefined;
      if (record.options !== undefined && (!record.options || typeof record.options !== 'object' || Array.isArray(record.options))) return undefined;
      specs.push({
        module: record.module,
        enabled: record.enabled as boolean | undefined,
        options: record.options as Record<string, unknown> | undefined,
      });
    }
    return specs;
  }
}

function contributesOf(mod: PluginModule): PluginContributes {
  if (mod.contributes) return mod.contributes;
  const manifest = mod.manifest;
  if (!manifest) return {};
  if (manifest.contributes) return manifest.contributes;
  return {
    shapes: manifest.shapes,
    commands: manifest.commands,
    decorators: manifest.decorators,
    attributes: manifest.attributes,
  };
}

function isContributes(value: unknown): value is PluginContributes {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return CATEGORIES.every(category => {
    const list = record[category];
    return list === undefined || (Array.isArray(list) && list.every(item => typeof item === 'string'));
  });
}

function sameContributes(declared: PluginContributes, registered: Registered): boolean {
  for (const category of CATEGORIES) {
    const expected = new Set(declared[category] ?? []);
    const actual = new Set(registered[category]);
    if (expected.size !== actual.size || [...expected].some(name => !actual.has(name))) return false;
  }
  return true;
}

function format(contributes: PluginContributes | Registered): string {
  const source = contributes as Record<Category, readonly string[] | undefined>;
  return CATEGORIES.map(category => {
    const values = source[category] ?? [];
    return `${category}=${values.length ? values.join(',') : '[]'}`;
  }).join(', ');
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
