# PJ1 按教材设计模式与 SOLID 原则的重构总结（期末复习对照版）

> **重构分支**：`refactor/textbook-patterns`（基于提交版本 `p2@786e6e7` 切出，`main`、`final`、`p2` 标签均未变动；可用 `git diff p2..HEAD` 查看全部差异）  
> **验证结果**：`npm run check`（`tsc` + `tsconfig.plugins.json` + **110 / 110** CLI 测试通过，含 102 项原测试与 8 项新增模式测试）+ `npm run check:extension`（**6 / 6** 通过）。

---

## 一、总览：原实现对照教材暴露的 8 处典型问题与重构映射

| 对应课件讲次 | 模式 / 原则 | 原实现的问题（对照《开卷资料整理》） | 重构后的教材标准实现 | 涉及文件 |
|---|---|---|---|---|
| **第 03 讲** | **Visitor（访问者）** | `StatsCommand` 直接写 `if (shape.tag === 'g' \|\| shape.children.length > 0)` 硬编码标签判断 | 引入 `ShapeVisitor`（`visitLeaf` / `visitContainer`）与 `Shape.accept()` 双分派；`StatsVisitor` 零标签分支统计，且不因插件新增图形破坏 OCP | `src/domain/ShapeVisitor.ts`、`Shape.ts`、`Group.ts`、`plugins/stats/index.ts` |
| **第 04 讲** | **Observer（观察者）** | ① `Editor` 用裸回调函数，无显式 `Subject`/`Observer` 接口；② `#emit` 无异常隔离，一个观察者抛错会阻断后续观察者并炸掉命令；③ `PluginLoader` 激活失败漏 `detach`（Lapsed Listener 内存泄漏） | 定义 `EditorObserver` / `EditorSubject`（接口留在发布方 `application` 包实现 DIP）；`Editor.#notify` 实现 Best-Effort 异常隔离；`ModifiedStarDecorator` 实现 `EditorObserver`；`PluginLoader` 托管订阅并在失败时自动 `detach` | `src/application/EditorObserver.ts`、`Editor.ts`、`src/plugin/PluginLoader.ts`、`plugins/tree-star/index.ts` |
| **第 05 讲** | **Decorator（装饰器）** | `DocumentRenderer.tree()` 用 `for` 循环串接字符串转换函数，不具备“接口一致 + 持有上游引用 + 递归嵌套”，本质是策略链而非经典 GoF Decorator | 仿照课件 Eclipse `ILabelProvider` + `DecoratingLabelProvider`：拆出 `TreeLineProvider`（Component）、`BaseTreeLineProvider`（ConcreteComponent）、`TreeLineDecorator`（抽象 Decorator）、`RuleTreeLineDecorator`（ConcreteDecorator）递归套娃装配 | `src/presentation/TreeLineProvider.ts`、`BaseTreeLineProvider.ts`、`TreeLineDecorator.ts`、`RuleTreeLineDecorator.ts`、`DocumentRenderer.ts` |
| **第 06 & 14 讲** | **Composite + LSP / ISP** | ① `SvgDocument.reorder()` 复用 `remove()+insert()`，对 `Box` 内部必要子部件调序时误触 `Box.remove()` 抛错（违背 LSP）；② `Box.clone()` 漏调 `copyInto()` 丢失外部属性（破坏不变量）；③ `Shape` 基类混入容器专属 `ungroupErrorMessage()`（违背 ISP） | ① `Group` 新增 `reorderChild()` 将“调序”与“移除”解耦；② 修复 `Box.clone()` 调用 `this.copyInto()`；③ 将 `ungroupErrorMessage()` 下移到 `Group`，叶子不再继承容器专属方法 | `src/domain/Shape.ts`、`Group.ts`、`SvgDocument.ts`、`plugins/box/index.ts` |
| **第 07 讲** | **Iterator（迭代器）** | `SvgDocument.shapes` 每次调用都递归拷贝完整数组 `Shape[]`，即使 `find(id)` 找到第一个节点也要先构造全树数组；叶子缺少空迭代器 | 新增惰性前序栈迭代器 `ShapeIterator implements IterableIterator<Shape>`；`SvgDocument` 实现 `Iterable<Shape>`（`ConcreteAggregate`），`find`/`container`/`assertAvailable` 均提前短路终止；`Shape.childIterator()` 叶子返回 `EMPTY_ITERATOR`（Null Object） | `src/domain/ShapeIterator.ts`、`SvgDocument.ts`、`Shape.ts`、`Group.ts` |
| **第 08 讲** | **Command（命令模式）** | 课件明确批判的 **AI 偷懒反模式**：`EditCommand` 不分操作复杂度，连移动一个矩形都要整文档克隆 3 次，消耗 $O(N)$ 内存 | 区分两类命令：① 6 条简单可逆命令（`Create`/`Delete`/`Move`/`Scale`/`ZOrder`/`AddTo`）改为**增量撤销**（记对象/索引或仅局部子树几何，**零整文档克隆**且无浮点误差）；② 仅复杂跨层重组与不可信插件处理器（`Group`/`Ungroup`/`Set`）继承 `SnapshotEditCommand`（Command + Memento） | `src/commands/EditCommand.ts`、`SnapshotEditCommand.ts`、`CommandHistory.ts` 及 9 个具体命令 |
| **第 11 讲** | **Strategy（策略模式）** | ① `SetCommand` 存在 `if (handler) ... else shape.setAttribute(...)` 分支；② `dir` 命令的排序规则写死在 `formatEntries` 内部，无法按需切换排序方式 | ① 引入 `DefaultAttributeHandler` 作为默认策略，`SetCommand` 始终面向 `AttributeHandler` 协作；② 仿照课件 `Collections.sort + Comparator`，抽离 `DirectorySortStrategy` 供方法参数/选项注入 | `src/domain/DefaultAttributeHandler.ts`、`src/commands/SetCommand.ts`、`plugins/dir/index.ts` |
| **第 10、13、14 讲** | **Adapter + SRP / DIP + 暂存提交** | ① `ShapeFactory` 同时承担通用注册分派与 6 个内置具体图形的静态 `import`（违背 SRP/DIP）；② `PluginLoader` 先直接写 live 注册表再事后回滚 | ① 将 6 类内置图形迁至 `BuiltInShapeProviders.ts`，`ShapeFactory` 仅依赖 `ShapeProvider` 并提供 `ShapeFactory.empty()`；② `PluginLoader` 改为**暂存注册 + 校验通过后一次原子提交**；保留 `dir`（`DirectoryAccess` ← `FileSystemDirectoryAccess`）与 `FileSvgStorage` 标准对象适配器 | `src/domain/BuiltInShapeProviders.ts`、`ShapeFactory.ts`、`src/plugin/PluginLoader.ts` |

---

## 二、逐讲深度剖析（结合期末高频考点）

### 1. 第 03 讲 Visitor：为什么不在 SVG 编辑器里写 `visitRect / visitCircle / visitBox`？
- **教材高频考点（思考题 2）**：经典 Visitor 适合**“Element 集合稳定、操作多变”**；而在插件化 SVG 编辑器中，图形类型是开放扩展的（`Box` 及未来新图形），如果把所有具体图形写进 `Visitor` 接口，每加一个图形插件就会破坏所有已有 Visitor（违背 OCP）。
- **重构巧思**：在树形图形模型中，**“叶子（Leaf） vs 容器（Container）”**这一二元结构角色是永恒稳定的。因此 `ShapeVisitor` 只声明 `visitLeaf(shape)` 与 `visitContainer(group)`：
  - `Shape.accept(v)` → `v.visitLeaf(this)`（第一次按元素实际类型分派 → 第二次按访问者实际类型分派）；
  - `Group.accept(v)` → `v.visitContainer(this)` + 递归 `child.accept(v)`。
- **效果**：`StatsVisitor` 彻底消灭了 `shape.tag === 'g'` 硬编码判断，且未来插件新增任何叶子或容器子类都无需修改 `ShapeVisitor` 或 `StatsVisitor`。

### 2. 第 04 讲 Observer：异常隔离与防内存泄漏（Lapsed Listener）
- **教材考点还原**：
  1. **接口留在发布方（跨包 DIP）**：`EditorObserver` 与 `EditorSubject` 定义在稳定核心包 `src/application/EditorObserver.ts`，下游插件 `plugins/tree-star` 反向实现 `EditorObserver`。
  2. **观察者抛异常怎么办（思考题 1）**：`Editor.#notify()` 遍历观察者快照副本并用 `try/catch` 隔离单点异常，确保 `observerB` 报错时 `observerA` 有效、`observerC` 仍能收到通知、核心文档编辑不回滚。
  3. **忘记 `detach` 导致内存泄漏**：`PluginLoader` 用 `Proxy` 包装传给插件的 `editor`，记录 `activate()` 期间所有 `attach()`/`on()` 调用；一旦插件激活抛错或 `contributes` 不符，自动全部 `detach()`。

### 3. 第 05 讲 Decorator：把“策略链”改造成真正的 GoF Decorator
- **教材辨析核心**：“Decorator 改皮肤（同接口 + 持有上游 + 递归套娃），Strategy 改内脏（替换内部算法）。”
- **重构结构**（对照课件 Eclipse `ILabelProvider` + `DecoratingLabelProvider`）：
  - `TreeLineProvider`（`Component`）：轻量单方法接口 `formatLine(shape, context): string`；
  - `BaseTreeLineProvider`（`ConcreteComponent`）：只做基础行渲染；
  - `TreeLineDecorator`（抽象 `Decorator`）：`implements TreeLineProvider` 且持有 `protected readonly component: TreeLineProvider`；
  - `RuleTreeLineDecorator`（`ConcreteDecorator`）：先调用 `super.formatLine()`，再叠加一条 `TreeDecorator` 规则。
- 在 `DocumentRenderer.tree()` 中形成真正的递归嵌套包装：`new RuleTreeLineDecorator(new RuleTreeLineDecorator(new BaseTreeLineProvider(), rule1), rule2)`，调用方只面对透明的 `TreeLineProvider`。

### 4. 第 06 & 14 讲 Composite + LSP / ISP
- **LSP 修复 1（`Group.reorderChild`）**：以前 `SvgDocument.reorder()` 用 `remove()` + `insert()` 模拟前移/后移，导致 `Box` 子类重写 `remove()` 保护必要子部件时，连合法的 `front b1-rect` 也跟着崩溃——这是典型的**“子类行为与父类隐式契约冲突”**。抽离 `Group.reorderChild()` 后，“调序”不触发“删除保护”，恢复可替换性。
- **LSP 修复 2（`Box.clone`）**：补齐 `this.copyInto(new Box(this.id))`，保持父类样式与外部属性在克隆后的不变量。
- **ISP 修复**：将 `ungroupErrorMessage()` 从 `Shape` 下移至 `Group`，`Rect`/`Circle` 等叶子节点不再被迫继承容器专属方法。

### 5. 第 07 讲 Iterator：惰性前序遍历与空对象迭代器
- `ShapeIterator` 维护显式游标栈，按需 `next()` 逐步吐出节点：
  - `SvgDocument.find(id)` 找到目标立即 `return`，不再先分配整棵树的数组；
  - 两个迭代器 `doc.createIterator()` 并行遍历互不干扰（位置状态存于迭代器自身）；
  - 叶子 `Shape.childIterator()` 返回全局共享 `EMPTY_ITERATOR`（对应第 06/07 讲 `NULL_ITERATOR`）。

### 6. 第 08 讲 Command：按操作特性分层（增量撤销 vs Memento 快照）
- 严格对应第 08 讲思考题（`AddShapeCommand`/`DeleteShapeCommand`/`MoveShapeCommand`）与 AI 编码红线：
  - **增量撤销命令（零整文档克隆）**：
    - `CreateCommand`：记录创建的 `Shape` 与插入位置；
    - `DeleteCommand`：同时记录被删的完整 `Shape` 对象引用、原父容器 ID 和**原索引 `index`**（undo 精确恢复 z-order）；
    - `MoveCommand` / `ScaleCommand`：仅在目标子树的局部克隆上预检防溢出，只记录受影响子树的 `GeometrySnapshot`（既无浮点误差，也不拷贝文档里无关的 999 个图形）；
    - `ZOrderCommand` / `AddToCommand`：$O(1)$ 记录原父级与原索引。
  - **快照事务命令（`SnapshotEditCommand`）**：仅对真正涉及跨层结构重组（`GroupCommand`/`UngroupCommand`）或第三方插件可能中途抛错的多子部件编辑（`SetCommand`）使用整文档 Memento 事务。

### 7. 第 10、11、13、14 讲 Adapter / Strategy / SRP & DIP
- **Adapter（第 10 讲）**：保留标准对象适配器 `FileSystemDirectoryAccess`（Target=`DirectoryAccess`，Adaptee=`node:fs/promises`）和 `FileSvgStorage`（Target=`DocumentStorage`）。
- **Strategy（第 11 讲）**：`DefaultAttributeHandler` 消除 `SetCommand` 中的 `if/else` 特殊路径；`DirectorySortStrategy` 以方法参数/构造注入方式解耦目录排序规则。
- **SRP & DIP（第 13–14 讲）**：`ShapeFactory` 剥离 6 个具体图形的静态导入至 `BuiltInShapeProviders.ts`，自身只依赖抽象 `ShapeProvider`。

---

## 三、新增测试与回归验证清单

全部新增专项测试位于 `test/patterns.test.ts`（共 8 项），配合原有 102 项 CLI 测试与 6 项扩展测试全部通过：
1. `Visitor (Lecture 03)`：验证双分派遍历 `Box` 嵌套容器与叶子节点及 `stats` 输出；
2. `Observer (Lecture 04)`：验证 `attach`/`detach` 生命周期及异常隔离（B 抛错不影响 A 和 C）；
3. `Observer + Staged Loader (Lecture 04)`：验证失败插件激活时自动 `detach` 观察者、零泄漏；
4. `Decorator (Lecture 05)`：验证 `TreeLineProvider` 递归嵌套包装与顺序敏感性；
5. `Composite + LSP/ISP (Lectures 06 & 14)`：验证 `front b1-rect` 及撤销、克隆保留 `stroke`/`opacity`、叶子无 `ungroupErrorMessage`；
6. `Iterator (Lecture 07)`：验证双并发惰性迭代器独立游标与叶子空迭代器；
7. `Command (Lecture 08)`：验证 6 条增量命令不替换 `SvgDocument` 引用（零整文档克隆）、无浮点误差、保留删除索引，以及与 `SnapshotEditCommand` 混合撤销重做；
8. `Strategy & DIP (Lectures 11 & 14)`：验证自定义 `DirectorySortStrategy` 注入与 `ShapeFactory.empty()` 空微内核工厂。
