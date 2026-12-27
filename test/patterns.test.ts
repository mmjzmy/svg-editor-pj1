import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SvgDocument } from '../src/domain/SvgDocument.js';
import { ShapeFactory } from '../src/domain/ShapeFactory.js';
import type { ShapeVisitor } from '../src/domain/ShapeVisitor.js';
import { Editor, type EditorEvent, type EditorObserver } from '../src/application/Editor.js';
import { CreateCommand } from '../src/commands/CreateCommand.js';
import { DeleteCommand } from '../src/commands/DeleteCommand.js';
import { MoveCommand } from '../src/commands/MoveCommand.js';
import { ScaleCommand } from '../src/commands/ScaleCommand.js';
import { ZOrderCommand } from '../src/commands/ZOrderCommand.js';
import { AddToCommand } from '../src/commands/AddToCommand.js';
import { GroupCommand } from '../src/commands/GroupCommand.js';
import { BaseTreeLineProvider } from '../src/presentation/BaseTreeLineProvider.js';
import { RuleTreeLineDecorator } from '../src/presentation/RuleTreeLineDecorator.js';
import type { TreeLineProvider } from '../src/presentation/TreeLineProvider.js';
import { formatEntries, type DirectorySortStrategy } from '../plugins/dir/index.js';
import { createHarness } from './support.js';

const noopStorage = { read: async () => { throw new Error('unused'); }, write: async () => {} };

test('Visitor (Lecture 03): double dispatch separates leaf and container handling across plugins', async () => {
  const h = createHarness();
  assert.deepEqual(await h.loader.load({ module: './plugins/box/index.ts' }), []);
  assert.deepEqual(await h.loader.load({ module: './plugins/stats/index.ts' }), []);
  await h.cli.execute('init');
  await h.cli.execute('create box b1 10 20 100 50 "Hi"');
  await h.cli.execute('create circle c1 5 5 10');

  const log: string[] = [];
  const visitor: ShapeVisitor = {
    visitContainer(group) { log.push(`container:${group.id}`); },
    visitLeaf(shape) { log.push(`leaf:${shape.tag}#${shape.id}`); },
  };
  h.editor.document.accept(visitor);
  assert.deepEqual(log, ['container:b1', 'leaf:rect#b1-rect', 'leaf:text#b1-label', 'leaf:circle#c1']);
  assert.equal(await h.cli.execute('stats'), 'rect: 1  text: 1  circle: 1  (total 3, containers 1)');
});

test('Observer (Lecture 04): attach/detach lifecycle and Best-Effort exception isolation', () => {
  const errors: unknown[] = [];
  const editor = new Editor(noopStorage, err => errors.push(err));
  const receivedA: string[] = [];
  const receivedC: string[] = [];

  const observerA: EditorObserver = { update(e: EditorEvent) { receivedA.push(e.type); } };
  const brokenB: EditorObserver = { update() { throw new Error('broken observer'); } };
  const observerC: EditorObserver = { update(e: EditorEvent) { receivedC.push(e.type); } };

  editor.attach(observerA);
  editor.attach(brokenB);
  editor.attach(observerC);

  editor.init();
  assert.deepEqual(receivedA, ['init']);
  assert.deepEqual(receivedC, ['init']);
  assert.equal(errors.length, 1);

  editor.detach(observerA);
  editor.canvas(200, 100);
  assert.deepEqual(receivedA, ['init']);
  assert.deepEqual(receivedC, ['init', 'canvas']);
});

test('Observer + Staged Loader (Lecture 04): failed plugin activation detaches its EditorObserver', async () => {
  const h = createHarness();
  let notifications = 0;
  const failingPlugin = {
    manifest: { name: 'leaker', commands: ['declared-missing'] },
    activate(ctx: { editor?: Editor; commands: { register: (c: { name: string; usage: string; execute(): string }) => void } }) {
      ctx.editor?.attach({ update() { notifications++; } });
      // Registers a different command name to trigger manifest mismatch rollback
      ctx.commands.register({ name: 'actual-other', usage: 'actual-other', execute: () => '' });
    },
  };
  const errors = await h.loader.loadModule(failingPlugin, 'leaker');
  assert.match(errors[0]!, /^error: plugin manifest mismatch/);
  assert.equal(h.registry.commands.size, 0);

  h.editor.init();
  assert.equal(notifications, 0, 'failed plugin observer must be detached automatically');
});

test('Decorator (Lecture 05): recursive GoF TreeLineProvider wrapping preserves order and transparency', () => {
  const factory = new ShapeFactory();
  const doc = new SvgDocument(800, 600);
  const rect = factory.create('rect', 'r1', ['0', '0', '10', '20']);
  doc.add(rect);

  const base: TreeLineProvider = new BaseTreeLineProvider();
  const withTag: TreeLineProvider = new RuleTreeLineDecorator(base, {
    name: 'tag',
    decorate(_s, line) { return `${line} [tag]`; },
  });
  const withStar: TreeLineProvider = new RuleTreeLineDecorator(withTag, {
    name: 'star',
    decorate(_s, line) { return `${line} *`; },
  });

  assert.equal(base.formatLine(rect, { document: doc, isRoot: false }), 'rect#r1 x=0 y=0 w=10 h=20');
  assert.equal(withStar.formatLine(rect, { document: doc, isRoot: false }), 'rect#r1 x=0 y=0 w=10 h=20 [tag] *');
});

test('Composite + LSP/ISP (Lectures 06 & 14): Box supports child z-order reorder and preserves attributes on clone', async () => {
  const h = createHarness();
  assert.deepEqual(await h.loader.load({ module: './plugins/box/index.ts' }), []);
  await h.cli.execute('init');
  await h.cli.execute('create box b1 0 0 100 50 "Hi"');

  // LSP fix: front/back inside Box reorders required children without triggering Box.remove() guard
  assert.equal(await h.cli.execute('front b1-rect'), 'rect#b1-rect moved to front');
  assert.deepEqual(h.editor.document.find('b1').children.map(c => c.id), ['b1-label', 'b1-rect']);
  assert.equal(await h.cli.execute('undo'), 'undone: rect#b1-rect moved to front');
  assert.deepEqual(h.editor.document.find('b1').children.map(c => c.id), ['b1-rect', 'b1-label']);

  // LSP invariant fix: Box.clone() preserves outer appearance and preserved attributes
  const box = h.editor.document.find('b1');
  box.setAttribute('stroke', 'navy');
  box.preserveAttribute('opacity', '0.5');
  const cloned = box.clone();
  assert.equal(cloned.attributes.stroke, 'navy');
  assert.equal(cloned.attributes.opacity, '0.5');

  // ISP check: leaf shapes do not carry container-only ungroupErrorMessage
  assert.equal('ungroupErrorMessage' in h.editor.document.find('b1-rect'), false);
});

test('Iterator (Lecture 07): lazy pre-order iteration supports independent concurrent cursors and empty leaf iterators', () => {
  const factory = new ShapeFactory();
  const doc = new SvgDocument();
  doc.add(factory.create('g', 'g1', []));
  doc.add(factory.create('rect', 'r1', ['0', '0', '10', '10']), doc.container('g1'));
  doc.add(factory.create('circle', 'c1', ['5', '5', '3']));

  const it1 = doc.createIterator();
  const it2 = doc.createIterator();

  assert.equal(it1.next().value?.id, 'g1');
  assert.equal(it1.next().value?.id, 'r1');
  assert.equal(it2.next().value?.id, 'g1');
  assert.equal(it1.next().value?.id, 'c1');
  assert.equal(it1.next().done, true);
  assert.equal(it2.next().value?.id, 'r1');

  // Null Object Iterator on leaf
  assert.equal(doc.find('c1').childIterator().next().done, true);
});

test('Command (Lecture 08): incremental commands undo/redo without cloning the whole document', () => {
  const factory = new ShapeFactory();
  const editor = new Editor(noopStorage);
  editor.init();
  const initialDoc = editor.document;

  editor.execute(new CreateCommand(factory, 'rect', 'r1', ['10', '20', '30', '40']));
  editor.execute(new CreateCommand(factory, 'circle', 'c1', ['1', '2', '3']));
  editor.execute(new CreateCommand(factory, 'g', 'g1', []));
  assert.equal(editor.document, initialDoc, 'CreateCommand should not clone whole document');

  editor.execute(new MoveCommand('r1', 0.1, 0.2));
  assert.equal(editor.document, initialDoc, 'MoveCommand should not clone whole document');
  editor.undo();
  assert.equal(editor.document.find('r1').attributes.x, '10', 'exact undo with zero float drift');
  editor.redo();
  assert.equal(editor.document.find('r1').attributes.x, '10.1');

  editor.execute(new ScaleCommand('c1', 0.3));
  assert.equal(editor.document, initialDoc, 'ScaleCommand should not clone whole document');
  editor.undo();
  assert.equal(editor.document.find('c1').attributes.cx, '1');

  editor.execute(new ZOrderCommand('r1', true));
  assert.deepEqual(editor.document.root.children.map(s => s.id), ['c1', 'g1', 'r1']);
  editor.undo();
  assert.deepEqual(editor.document.root.children.map(s => s.id), ['r1', 'c1', 'g1']);

  editor.execute(new AddToCommand('g1', 'c1'));
  assert.equal(editor.document.parent(editor.document.find('c1')).id, 'g1');
  editor.undo();
  assert.deepEqual(editor.document.root.children.map(s => s.id), ['r1', 'c1', 'g1']);

  editor.execute(new DeleteCommand('c1'));
  assert.deepEqual(editor.document.root.children.map(s => s.id), ['r1', 'g1']);
  editor.undo();
  assert.deepEqual(editor.document.root.children.map(s => s.id), ['r1', 'c1', 'g1'], 'DeleteCommand restores exact z-order index');

  // Interleaving incremental and SnapshotEditCommand remains consistent
  editor.execute(new GroupCommand('pair', ['r1', 'c1']));
  editor.execute(new MoveCommand('pair', 5, 5));
  editor.undo();
  editor.undo();
  assert.deepEqual(editor.document.root.children.map(s => s.id), ['r1', 'c1', 'g1']);
});

test('Strategy & DIP (Lectures 11 & 14): injectable DirectorySortStrategy and empty micro-kernel ShapeFactory', () => {
  const reverseByName: DirectorySortStrategy = {
    compare(a, b) { return b.name.localeCompare(a.name); },
  };
  const output = formatEntries([
    { name: 'a.txt', kind: 'file' },
    { name: 'z-dir', kind: 'directory' },
    { name: 'm.txt', kind: 'file' },
  ], reverseByName);
  assert.equal(output, '[DIR]  z-dir\n[FILE] m.txt\n[FILE] a.txt');

  const emptyFactory = ShapeFactory.empty();
  assert.equal(emptyFactory.has('rect'), false);
  assert.throws(() => emptyFactory.create('rect', 'r1', ['0', '0', '1', '1']), /unknown shape type/);
});
