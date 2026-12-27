import { readdir } from 'node:fs/promises';
import type { Editor } from '../../src/application/Editor.js';
import type { CommandPlugin, PluginModule } from '../../src/plugin/api.js';
import type { DirectoryAccess, DirectoryEntry, DirectoryEntryKind } from '../../src/domain/Directory.js';

/** Strategy Pattern (Lecture 11, Comparator): pluggable sorting strategy for directory entries. */
export interface DirectorySortStrategy {
  compare(a: DirectoryEntry, b: DirectoryEntry): number;
}

const KIND_ORDER: Record<DirectoryEntryKind, number> = { directory: 0, file: 1, other: 2 };
const KIND_TAG: Record<DirectoryEntryKind, string> = { directory: '[DIR] ', file: '[FILE]', other: '[OTHER]' };

export class DefaultDirectorySortStrategy implements DirectorySortStrategy {
  compare(a: DirectoryEntry, b: DirectoryEntry): number {
    const kindDiff = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (kindDiff !== 0) return kindDiff;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  }
}

export interface DirOptions {
  readonly access?: DirectoryAccess;
  readonly cwd?: () => string;
  readonly sortStrategy?: DirectorySortStrategy;
}

const DEFAULT_SORT: DirectorySortStrategy = new DefaultDirectorySortStrategy();

/** Renders one directory listing using the provided Strategy (Lecture 11: method-parameter strategy). */
export function formatEntries(
  entries: readonly DirectoryEntry[],
  sortStrategy: DirectorySortStrategy = DEFAULT_SORT,
): string {
  const sorted = [...entries].sort((a, b) => sortStrategy.compare(a, b));
  return sorted.map(entry => `${KIND_TAG[entry.kind]} ${entry.name}`).join('\n') || '(empty directory)';
}

/** Object Adapter (Lecture 10): adapts node:fs/promises readdir to DirectoryAccess Target. */
export class FileSystemDirectoryAccess implements DirectoryAccess {
  async list(path: string): Promise<DirectoryEntry[]> {
    try {
      const entries = await readdir(path, { withFileTypes: true });
      return entries.map(entry => ({
        name: entry.name,
        kind: entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : 'other',
      }));
    } catch {
      throw new Error(`cannot read directory: ${path}`);
    }
  }
}

export class DirCommand implements CommandPlugin {
  readonly name = 'dir';
  readonly usage = 'dir';
  constructor(
    private readonly access: DirectoryAccess = new FileSystemDirectoryAccess(),
    private readonly cwd: () => string = () => process.cwd(),
    private readonly sortStrategy: DirectorySortStrategy = DEFAULT_SORT,
  ) {}
  async execute(_editor: Editor, args: string[]): Promise<string> {
    if (args.length) throw new Error('usage: dir');
    return formatEntries(await this.access.list(this.cwd()), this.sortStrategy);
  }
}

export function createDirCommand(options: DirOptions = {}): CommandPlugin {
  return new DirCommand(options.access, options.cwd, options.sortStrategy);
}

export function createDirPlugin(defaults: DirOptions = {}): PluginModule {
  return {
    manifest: { name: 'dir', commands: ['dir'] },
    activate(ctx, options) {
      const access = (options?.access as DirectoryAccess | undefined)
        ?? defaults.access
        ?? new FileSystemDirectoryAccess();
      const configuredCwd = options?.cwd;
      const cwd = typeof configuredCwd === 'string' ? (() => configuredCwd) : defaults.cwd ?? (() => process.cwd());
      const sortStrategy = (options?.sortStrategy as DirectorySortStrategy | undefined) ?? defaults.sortStrategy ?? DEFAULT_SORT;
      ctx.commands.register(new DirCommand(access, cwd, sortStrategy));
    },
  };
}

export default createDirPlugin();
