# TodoList Pro Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个 Microsoft To Do 风格的 VS Code 侧边栏待办插件（未完成/已完成分组、双击编辑、标星置顶、拖拽排序，按项目存储）。

**Architecture:** Webview 侧边栏；宿主侧 `extension.js` 只负责注册视图、读写 `.vscode/todos.json`、拼装带 CSP nonce 的 HTML 外壳；前端拆成纯逻辑模块 `media/todo-logic.js`（可在 Node 下单测）与 DOM/交互层 `media/main.js`；样式在 `media/styles.css`，全部用 `--vscode-*` 变量适配主题。

**Tech Stack:** VS Code Extension API（纯 JS，无框架）、Node 内置 `node:test`（零依赖单测）、原生 HTML5 拖拽。

## Global Constraints

- `engines.vscode`: `^1.60.0`；开发/测试机 Node ≥ 18（本机 v20）。
- 零运行时依赖；唯一 devDependency 为可选的 `@types/vscode`（仅智能提示，测试不需要）。
- 命名固定：`name` = `todolist-pro`，`publisher` = `self`，`version` = `0.1.0`。
- 数据存储路径固定：工作区下 `.vscode/todos.json`。
- Webview 必须启用 CSP：`default-src 'none'`，脚本仅允许带 nonce，样式/图片仅允许 `webview.cspSource`；禁止内联脚本。
- UI 文案用中文。
- 纯逻辑一律写成**不可变**函数（返回新数组/对象，不改入参）。
- `media/todo-logic.js` 用 UMD 双导出：Node 下 `module.exports`，浏览器下挂到全局 `TodoLogic`。

---

### Task 1: 项目脚手架与宿主外壳

**Files:**
- Create: `D:\E\Self\todolist-pro\package.json`
- Create: `D:\E\Self\todolist-pro\extension.js`
- Create: `D:\E\Self\todolist-pro\media\main.js`（占位）
- Create: `D:\E\Self\todolist-pro\media\styles.css`（占位）
- Create: `D:\E\Self\todolist-pro\media\todo-logic.js`（占位空壳）
- Create: `D:\E\Self\todolist-pro\.vscode\launch.json`
- Create: `D:\E\Self\todolist-pro\.gitignore`
- Copy: `icon\todolist-logo.png`（从参考插件复制）

**Interfaces:**
- Produces: 宿主 → 前端消息 `{type:'loadedTodos', todos}` 与 `{type:'noWorkspace'}`；前端 → 宿主消息 `{type:'loadTodos'}` 与 `{type:'saveTodos', todos}`。这些是后续 `main.js` 依赖的协议。

- [ ] **Step 1: 初始化 git 并创建 `package.json`**

在 `D:\E\Self\todolist-pro` 下 `git init`，然后创建 `package.json`：

```json
{
  "name": "todolist-pro",
  "displayName": "TodoList Pro - 分组待办清单",
  "description": "Microsoft To Do 风格的侧边栏待办：未完成/已完成分组、双击编辑、标星置顶、拖拽排序，按项目存储。",
  "version": "0.1.0",
  "publisher": "self",
  "license": "MIT",
  "engines": { "vscode": "^1.60.0" },
  "categories": ["Other"],
  "keywords": ["todo", "todolist", "task", "待办", "任务管理"],
  "icon": "icon/todolist-logo.png",
  "activationEvents": ["onView:todolistView"],
  "main": "./extension.js",
  "contributes": {
    "viewsContainers": {
      "activitybar": [
        { "id": "todolist-sidebar", "title": "待办事项", "icon": "$(checklist)" }
      ]
    },
    "views": {
      "todolist-sidebar": [
        { "type": "webview", "id": "todolistView", "name": "我的待办" }
      ]
    },
    "commands": [
      { "command": "todolist.refresh", "title": "刷新待办事项", "icon": "$(refresh)" }
    ]
  },
  "scripts": {
    "test": "node --test"
  },
  "devDependencies": {
    "@types/vscode": "^1.60.0"
  }
}
```

- [ ] **Step 2: 创建 `.gitignore` 与 `.vscode/launch.json`**

`.gitignore`：
```
node_modules/
*.vsix
```

`.vscode/launch.json`（让在 VS Code 里按 F5 能启动扩展开发宿主）：
```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Run Extension",
      "type": "extensionHost",
      "request": "launch",
      "args": ["--extensionDevelopmentPath=${workspaceFolder}"]
    }
  ]
}
```

- [ ] **Step 3: 复制图标**

把参考插件的 PNG 复制过来：
Run:
```bash
mkdir -p "/d/E/Self/todolist-pro/icon" && cp "/c/Users/LinLong/.vscode/extensions/icecoconutstudio.todolist-widget-1.0.2/icon/todolist-logo.png" "/d/E/Self/todolist-pro/icon/todolist-logo.png"
```
Expected: `icon/todolist-logo.png` 存在（约 10KB）。

- [ ] **Step 4: 创建占位前端文件**

`media/todo-logic.js`（暂时只放 UMD 空壳，后续任务填充）：
```js
(function (root) {
  'use strict';
  const api = {};
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TodoLogic = api;
  }
})(typeof self !== 'undefined' ? self : this);
```

`media/styles.css`（占位一行，Task 5 写全）：
```css
body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); }
```

`media/main.js`（占位，仅验证脚本能加载）：
```js
(function () {
  const vscode = acquireVsCodeApi();
  vscode.postMessage({ type: 'loadTodos' });
  window.addEventListener('message', () => {});
})();
```

- [ ] **Step 5: 写 `extension.js`（宿主完整版）**

```js
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');

function activate(context) {
  const provider = new TodoListViewProvider(context.extensionUri);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('todolistView', provider)
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('todolist.refresh', () => provider.refresh())
  );
}

function getNonce() {
  let text = '';
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) text += chars.charAt(Math.floor(Math.random() * chars.length));
  return text;
}

function todoFilePath() {
  const folder = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
  if (!folder) return null;
  return path.join(folder.uri.fsPath, '.vscode', 'todos.json');
}

class TodoListViewProvider {
  constructor(extensionUri) {
    this._extensionUri = extensionUri;
    this._view = undefined;
  }

  resolveWebviewView(webviewView) {
    this._view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this._extensionUri, 'media')]
    };
    webviewView.webview.html = this._getHtml(webviewView.webview);
    webviewView.webview.onDidReceiveMessage((msg) => {
      switch (msg.type) {
        case 'loadTodos': this._sendTodos(); break;
        case 'saveTodos': this._saveTodos(msg.todos); break;
      }
    });
  }

  refresh() {
    if (this._view) this._view.webview.html = this._getHtml(this._view.webview);
  }

  _sendTodos() {
    const file = todoFilePath();
    if (!file) { this._view && this._view.webview.postMessage({ type: 'noWorkspace' }); return; }
    let todos = [];
    try {
      if (fs.existsSync(file)) todos = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      console.error('TodoList Pro: 读取 todos.json 失败', e);
    }
    this._view && this._view.webview.postMessage({ type: 'loadedTodos', todos });
  }

  _saveTodos(todos) {
    const file = todoFilePath();
    if (!file) return;
    try {
      const dir = path.dirname(file);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(todos, null, 2));
    } catch (e) {
      console.error('TodoList Pro: 保存 todos.json 失败', e);
    }
  }

  _getHtml(webview) {
    const nonce = getNonce();
    const uri = (f) => webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', f));
    const styleUri = uri('styles.css');
    const logicUri = uri('todo-logic.js');
    const scriptUri = uri('main.js');
    const csp = [
      "default-src 'none'",
      `style-src ${webview.cspSource}`,
      `img-src ${webview.cspSource}`,
      `font-src ${webview.cspSource}`,
      `script-src 'nonce-${nonce}'`
    ].join('; ');

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="${styleUri}" rel="stylesheet">
  <title>待办事项</title>
</head>
<body>
  <div class="widget-header">
    <h1>我的待办</h1>
    <div class="stats">
      <span>总计 <strong id="totalCount">0</strong></span>
      <span class="completed-stat">完成 <strong id="completedCount">0</strong></span>
    </div>
  </div>
  <div id="noWorkspace" class="no-workspace" hidden>⚠ 未打开文件夹，任务仅临时保存</div>
  <div class="add-todo">
    <input type="text" id="todoInput" placeholder="添加新的待办事项…" maxlength="200">
    <button id="addBtn" class="btn-add">添加</button>
  </div>
  <div id="content"></div>
  <div class="widget-footer">
    <button id="clearCompleted" class="btn-clear">清除已完成</button>
  </div>
  <script nonce="${nonce}" src="${logicUri}"></script>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function deactivate() {}

module.exports = { activate, deactivate };
```

- [ ] **Step 6: 手动验证（扩展开发宿主）**

在 VS Code 打开 `D:\E\Self\todolist-pro` 文件夹，按 **F5** 启动"Extension Development Host"。在新窗口中：
1. 点击左侧活动栏的"待办事项"（✓/checklist）图标。
2. 面板标题显示"我的待办"，出现输入框、"添加"按钮、"清除已完成"按钮、统计"总计 0 / 完成 0"。
3. 在面板里右键 → "Open Webview Developer Tools"（或命令面板 `Developer: Open Webview Developer Tools`），Console 无 CSP 报错、无 404。
Expected: 空面板正常显示，控制台干净（`main.js`/`todo-logic.js`/`styles.css` 均 200 加载）。

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: scaffold todolist-pro extension host and empty webview"
```

---

### Task 2: 纯逻辑 — 增删改与统计（TDD）

**Files:**
- Modify: `media/todo-logic.js`
- Test: `test/crud.test.js`

**Interfaces:**
- Produces:
  - `addTodo(todos, text, id, createdAt) -> Todo[]`（trim；空文本原样返回；新项插到数组头部；不改入参）
  - `toggleCompleted(todos, id) -> Todo[]`
  - `editText(todos, id, newText) -> Todo[]`（trim；空文本视为取消，原样返回）
  - `deleteTodo(todos, id) -> Todo[]`
  - `stats(todos) -> { total:number, completed:number }`
  - Todo 形状：`{ id, text, completed:boolean, important:boolean, createdAt:string }`

- [ ] **Step 1: 写失败测试 `test/crud.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert');
const T = require('../media/todo-logic.js');

test('addTodo 在头部插入一个未完成任务', () => {
  const out = T.addTodo([], 'hello', 1, '2026-01-01');
  assert.strictEqual(out.length, 1);
  assert.deepStrictEqual(out[0], { id: 1, text: 'hello', completed: false, important: false, createdAt: '2026-01-01' });
});

test('addTodo 去除首尾空白', () => {
  assert.strictEqual(T.addTodo([], '  hi  ', 1, '')[0].text, 'hi');
});

test('addTodo 忽略纯空白文本', () => {
  assert.deepStrictEqual(T.addTodo([], '   ', 1, ''), []);
});

test('addTodo 不修改入参数组', () => {
  const input = [];
  T.addTodo(input, 'x', 1, '');
  assert.strictEqual(input.length, 0);
});

test('addTodo 新项排在已有项前面', () => {
  const out = T.addTodo([{ id: 1 }], 'new', 2, '');
  assert.deepStrictEqual(out.map(t => t.id), [2, 1]);
});

test('toggleCompleted 只翻转匹配 id', () => {
  const out = T.toggleCompleted([{ id: 1, completed: false }, { id: 2, completed: false }], 1);
  assert.strictEqual(out[0].completed, true);
  assert.strictEqual(out[1].completed, false);
});

test('editText 更新并 trim 文本', () => {
  assert.strictEqual(T.editText([{ id: 1, text: 'old' }], 1, '  new ')[0].text, 'new');
});

test('editText 空文本保留原值（取消）', () => {
  assert.strictEqual(T.editText([{ id: 1, text: 'old' }], 1, '   ')[0].text, 'old');
});

test('deleteTodo 删除匹配 id', () => {
  assert.deepStrictEqual(T.deleteTodo([{ id: 1 }, { id: 2 }], 1), [{ id: 2 }]);
});

test('stats 统计总数与完成数', () => {
  assert.deepStrictEqual(
    T.stats([{ completed: true }, { completed: false }, { completed: true }]),
    { total: 3, completed: 2 }
  );
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test`
Expected: FAIL —— 报错类似 `T.addTodo is not a function`（占位模块的 `api` 为空对象）。

- [ ] **Step 3: 实现最小代码**

把 `media/todo-logic.js` 替换为：
```js
(function (root) {
  'use strict';

  function addTodo(todos, text, id, createdAt) {
    const trimmed = String(text).trim();
    if (!trimmed) return todos;
    return [{ id, text: trimmed, completed: false, important: false, createdAt }, ...todos];
  }

  function toggleCompleted(todos, id) {
    return todos.map(t => (t.id === id ? { ...t, completed: !t.completed } : t));
  }

  function editText(todos, id, newText) {
    const trimmed = String(newText).trim();
    if (!trimmed) return todos;
    return todos.map(t => (t.id === id ? { ...t, text: trimmed } : t));
  }

  function deleteTodo(todos, id) {
    return todos.filter(t => t.id !== id);
  }

  function stats(todos) {
    return { total: todos.length, completed: todos.filter(t => t.completed).length };
  }

  const api = { addTodo, toggleCompleted, editText, deleteTodo, stats };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TodoLogic = api;
  }
})(typeof self !== 'undefined' ? self : this);
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test`
Expected: PASS —— 所有 crud 用例通过（`# pass 10`，`# fail 0`）。

- [ ] **Step 5: Commit**

```bash
git add media/todo-logic.js test/crud.test.js
git commit -m "feat: add CRUD + stats todo logic with tests"
```

---

### Task 3: 纯逻辑 — 归一化与分组视图/排序（TDD）

**Files:**
- Modify: `media/todo-logic.js`
- Test: `test/views.test.js`

**Interfaces:**
- Consumes: Task 2 中的 Todo 形状。
- Produces:
  - `normalize(todos) -> Todo[]`（非数组返回 `[]`；丢弃缺 `id`/`text` 的项；补齐 `completed/important/createdAt` 默认值）
  - `incompleteView(todos) -> Todo[]`（未完成项，稳定排序：`important` 优先，其余保持数组顺序；不改入参）
  - `completeView(todos) -> Todo[]`（已完成项，数组顺序）

- [ ] **Step 1: 写失败测试 `test/views.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert');
const T = require('../media/todo-logic.js');

test('normalize 补齐缺省字段并丢弃非法项', () => {
  const out = T.normalize([
    { id: 1, text: 'a' },
    { id: 2, text: 'b', completed: true, important: true, createdAt: '2026' },
    { text: 'no id' },
    null,
    42
  ]);
  assert.strictEqual(out.length, 2);
  assert.deepStrictEqual(out[0], { id: 1, text: 'a', completed: false, important: false, createdAt: '' });
  assert.deepStrictEqual(out[1], { id: 2, text: 'b', completed: true, important: true, createdAt: '2026' });
});

test('normalize 对非数组返回空数组', () => {
  assert.deepStrictEqual(T.normalize(null), []);
  assert.deepStrictEqual(T.normalize(undefined), []);
  assert.deepStrictEqual(T.normalize({}), []);
});

test('incompleteView 排除已完成项', () => {
  const out = T.incompleteView([{ id: 1, completed: true }, { id: 2, completed: false }]);
  assert.deepStrictEqual(out.map(t => t.id), [2]);
});

test('incompleteView 星标置顶且同级稳定', () => {
  const todos = [
    { id: 1, completed: false, important: false },
    { id: 2, completed: false, important: true },
    { id: 3, completed: false, important: false },
    { id: 4, completed: false, important: true }
  ];
  assert.deepStrictEqual(T.incompleteView(todos).map(t => t.id), [2, 4, 1, 3]);
});

test('incompleteView 不修改入参顺序', () => {
  const todos = [
    { id: 1, completed: false, important: false },
    { id: 2, completed: false, important: true }
  ];
  T.incompleteView(todos);
  assert.deepStrictEqual(todos.map(t => t.id), [1, 2]);
});

test('completeView 仅返回已完成项，保持数组顺序', () => {
  const out = T.completeView([{ id: 1, completed: true }, { id: 2, completed: false }, { id: 3, completed: true }]);
  assert.deepStrictEqual(out.map(t => t.id), [1, 3]);
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test`
Expected: FAIL —— `T.normalize is not a function`（crud 用例仍通过）。

- [ ] **Step 3: 实现最小代码**

在 `media/todo-logic.js` 中，`const api = {...}` 之前插入以下三个函数：
```js
  function normalize(todos) {
    if (!Array.isArray(todos)) return [];
    return todos
      .filter(t => t && typeof t === 'object' && t.id != null && Number.isFinite(Number(t.id)) && typeof t.text === 'string')
      .map(t => ({
        id: Number(t.id),
        text: t.text,
        completed: !!t.completed,
        important: !!t.important,
        createdAt: typeof t.createdAt === 'string' ? t.createdAt : ''
      }));
  }

  function incompleteView(todos) {
    return todos
      .filter(t => !t.completed)
      .sort((a, b) => (b.important ? 1 : 0) - (a.important ? 1 : 0));
  }

  function completeView(todos) {
    return todos.filter(t => t.completed);
  }
```
并把 api 行更新为：
```js
  const api = { addTodo, toggleCompleted, editText, deleteTodo, stats, normalize, incompleteView, completeView };
```
（说明：`Array.prototype.filter` 已返回新数组，`sort` 在其上原地排序不影响入参；V8 的 `sort` 自 Node 12 起稳定。）

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test`
Expected: PASS —— crud 与 views 全部通过。

- [ ] **Step 5: Commit**

```bash
git add media/todo-logic.js test/views.test.js
git commit -m "feat: add normalize + grouped views with important-pinning"
```

---

### Task 4: 纯逻辑 — 标星、清除已完成、拖拽重排（TDD）

**Files:**
- Modify: `media/todo-logic.js`
- Test: `test/reorder.test.js`

**Interfaces:**
- Consumes: Task 2/3 的 Todo 形状与视图函数。
- Produces:
  - `toggleImportant(todos, id) -> Todo[]`
  - `clearCompleted(todos) -> Todo[]`
  - `reorder(todos, draggedId, targetId) -> Todo[]`（把 dragged 移到 target 之前；跨完成状态或跨 important 级别时原样返回；同 id 原样返回；不改入参）

- [ ] **Step 1: 写失败测试 `test/reorder.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert');
const T = require('../media/todo-logic.js');

test('toggleImportant 翻转匹配项', () => {
  const out = T.toggleImportant([{ id: 1, important: false }], 1);
  assert.strictEqual(out[0].important, true);
});

test('clearCompleted 删除所有已完成项', () => {
  const out = T.clearCompleted([{ id: 1, completed: true }, { id: 2, completed: false }, { id: 3, completed: true }]);
  assert.deepStrictEqual(out.map(t => t.id), [2]);
});

test('reorder 在同级内把 dragged 移到 target 之前', () => {
  const todos = [
    { id: 1, completed: false, important: false },
    { id: 2, completed: false, important: false },
    { id: 3, completed: false, important: false }
  ];
  assert.deepStrictEqual(T.reorder(todos, 3, 1).map(t => t.id), [3, 1, 2]);
});

test('reorder 向下拖：dragged 落在 target 之前', () => {
  const todos = [
    { id: 1, completed: false, important: false },
    { id: 2, completed: false, important: false },
    { id: 3, completed: false, important: false }
  ];
  assert.deepStrictEqual(T.reorder(todos, 1, 3).map(t => t.id), [2, 1, 3]);
});

test('reorder 跨完成状态时不动', () => {
  const todos = [{ id: 1, completed: false, important: false }, { id: 2, completed: true, important: false }];
  assert.deepStrictEqual(T.reorder(todos, 1, 2).map(t => t.id), [1, 2]);
});

test('reorder 跨 important 级别时不动', () => {
  const todos = [{ id: 1, completed: false, important: true }, { id: 2, completed: false, important: false }];
  assert.deepStrictEqual(T.reorder(todos, 2, 1).map(t => t.id), [1, 2]);
});

test('reorder 同 id 不动', () => {
  const todos = [{ id: 1, completed: false, important: false }];
  assert.deepStrictEqual(T.reorder(todos, 1, 1).map(t => t.id), [1]);
});

test('reorder 目标不存在时不动', () => {
  const todos = [{ id: 1, completed: false, important: false }];
  assert.deepStrictEqual(T.reorder(todos, 1, 999).map(t => t.id), [1]);
});

test('reorder 不修改入参数组', () => {
  const todos = [
    { id: 1, completed: false, important: false },
    { id: 2, completed: false, important: false }
  ];
  T.reorder(todos, 2, 1);
  assert.deepStrictEqual(todos.map(t => t.id), [1, 2]);
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test`
Expected: FAIL —— `T.reorder is not a function`。

- [ ] **Step 3: 实现最小代码**

在 `media/todo-logic.js` 的 `const api = {...}` 之前插入：
```js
  function toggleImportant(todos, id) {
    return todos.map(t => (t.id === id ? { ...t, important: !t.important } : t));
  }

  function clearCompleted(todos) {
    return todos.filter(t => !t.completed);
  }

  function reorder(todos, draggedId, targetId) {
    if (draggedId === targetId) return todos;
    const dragged = todos.find(t => t.id === draggedId);
    const target = todos.find(t => t.id === targetId);
    if (!dragged || !target) return todos;
    if (dragged.completed !== target.completed) return todos;
    if (!!dragged.important !== !!target.important) return todos;
    const arr = todos.filter(t => t.id !== draggedId);
    const targetIndex = arr.findIndex(t => t.id === targetId);
    arr.splice(targetIndex, 0, dragged);
    return arr;
  }
```
并更新 api 行：
```js
  const api = { addTodo, toggleCompleted, editText, deleteTodo, stats, normalize, incompleteView, completeView, toggleImportant, clearCompleted, reorder };
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node --test`
Expected: PASS —— 三个测试文件全部通过（`# fail 0`）。

- [ ] **Step 5: Commit**

```bash
git add media/todo-logic.js test/reorder.test.js
git commit -m "feat: add important toggle, clearCompleted, drag reorder logic"
```

---

### Task 5: 前端主体 — 渲染/分组/折叠/增删完成/清除（DOM，手动验证）

**Files:**
- Modify: `media/main.js`（完整实现）
- Modify: `media/styles.css`（完整实现，含后续 Task 6/7/8 需要的编辑/星标/拖拽/无工作区样式，一次写全）

**Interfaces:**
- Consumes: `window.TodoLogic` 全部函数；宿主消息协议（Task 1）。
- Produces: 全局函数（供 Task 6/7/8 修改）：`render()`、`rowHtml(todo)`、`setTodos(next)`、`onContentClick(e)`、事件委托挂在 `#content` 上。渲染出的每个 `<li class="todo-item" data-id=...>` 内含 `[data-act="toggle"|"delete"]`。

- [ ] **Step 1: 写 `media/main.js`（本任务版本）**

```js
(function () {
  'use strict';
  const vscode = acquireVsCodeApi();
  const T = window.TodoLogic;

  let todos = [];
  let collapsed = false; // 已完成组是否折叠
  let seq = 0;

  const $ = (id) => document.getElementById(id);

  function newId() {
    seq = (seq + 1) % 1000;
    return Date.now() * 1000 + seq;
  }

  function persistState() {
    vscode.setState({ todos, collapsed });
  }

  function setTodos(next) {
    todos = next;
    persistState();
    vscode.postMessage({ type: 'saveTodos', todos });
    render();
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- actions ---
  function addTodo() {
    const input = $('todoInput');
    const next = T.addTodo(todos, input.value, newId(), new Date().toISOString());
    if (next !== todos) {
      input.value = '';
      input.focus();
      setTodos(next);
    }
  }

  function onClearCompleted() {
    setTodos(T.clearCompleted(todos));
  }

  // --- render ---
  function rowHtml(todo) {
    const cls = ['todo-item'];
    if (todo.completed) cls.push('completed');
    if (todo.important) cls.push('important');
    return `<li class="${cls.join(' ')}" data-id="${escapeHtml(String(todo.id))}">
      <div class="todo-checkbox" data-act="toggle" title="标记完成"></div>
      <span class="todo-text">${escapeHtml(todo.text)}</span>
      <div class="todo-actions">
        <button class="btn-delete" data-act="delete" title="删除">🗑</button>
      </div>
    </li>`;
  }

  function render() {
    const s = T.stats(todos);
    $('totalCount').textContent = s.total;
    $('completedCount').textContent = s.completed;
    $('clearCompleted').disabled = s.completed === 0;

    const content = $('content');
    if (todos.length === 0) {
      content.innerHTML = '<div class="empty-state">暂无待办事项<br><small>开始添加第一个任务吧！</small></div>';
      return;
    }

    const incomplete = T.incompleteView(todos);
    const complete = T.completeView(todos);

    let html = `<ul class="todo-list" id="incompleteList">${incomplete.map(rowHtml).join('')}</ul>`;
    if (complete.length) {
      html += `<div class="group-header" id="completedHeader">
        <span class="chevron">${collapsed ? '▸' : '▾'}</span> 已完成 (${complete.length})
      </div>`;
      if (!collapsed) {
        html += `<ul class="todo-list completed-list" id="completedList">${complete.map(rowHtml).join('')}</ul>`;
      }
    }
    content.innerHTML = html;
  }

  // --- events (delegation on #content) ---
  function onContentClick(e) {
    if (e.target.closest('#completedHeader')) {
      collapsed = !collapsed;
      persistState();
      render();
      return;
    }
    const item = e.target.closest('.todo-item');
    if (!item) return;
    const id = Number(item.dataset.id);
    const act = e.target.dataset.act;
    if (act === 'toggle') setTodos(T.toggleCompleted(todos, id));
    else if (act === 'delete') setTodos(T.deleteTodo(todos, id));
  }

  // --- host messages ---
  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m.type === 'loadedTodos') {
      todos = T.normalize(m.todos);
      persistState();
      render();
    } else if (m.type === 'noWorkspace') {
      $('noWorkspace').hidden = false;
    }
  });

  // --- init ---
  function init() {
    const state = vscode.getState();
    if (state) {
      todos = Array.isArray(state.todos) ? state.todos : [];
      collapsed = !!state.collapsed;
      render();
    }
    vscode.postMessage({ type: 'loadTodos' });

    $('addBtn').addEventListener('click', addTodo);
    $('todoInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') addTodo(); });
    $('clearCompleted').addEventListener('click', onClearCompleted);
    $('content').addEventListener('click', onContentClick);
  }

  init();
})();
```

- [ ] **Step 2: 写 `media/styles.css`（完整版，含后续任务样式）**

```css
* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  font-family: var(--vscode-font-family);
  font-size: var(--vscode-font-size);
  background: var(--vscode-sideBar-background);
  color: var(--vscode-sideBar-foreground);
  overflow-x: hidden;
}

.widget-header {
  padding: 14px 16px;
  background: var(--vscode-sideBarSectionHeader-background);
  border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border);
}
.widget-header h1 {
  font-size: 14px; font-weight: 600; margin-bottom: 10px;
  color: var(--vscode-sideBarTitle-foreground);
  display: flex; align-items: center; gap: 8px;
}
.widget-header h1::before {
  content: '\2713';
  width: 18px; height: 18px; line-height: 18px; text-align: center;
  background: var(--vscode-button-background); color: var(--vscode-button-foreground);
  border-radius: 3px; font-size: 12px;
}
.stats { display: flex; gap: 16px; font-size: 12px; color: var(--vscode-descriptionForeground); }
.stats strong { color: var(--vscode-charts-blue); font-weight: 600; }
.stats .completed-stat strong { color: var(--vscode-charts-green); }

.no-workspace {
  padding: 8px 16px; font-size: 12px;
  color: var(--vscode-inputValidation-warningForeground, var(--vscode-descriptionForeground));
  background: var(--vscode-inputValidation-warningBackground, transparent);
  border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border);
}

.add-todo {
  padding: 10px; display: flex; gap: 8px;
  border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border);
}
#todoInput {
  flex: 1; padding: 6px 10px; font-size: 13px; outline: none; border-radius: 4px;
  background: var(--vscode-input-background); color: var(--vscode-input-foreground);
  border: 1px solid var(--vscode-input-border); font-family: var(--vscode-font-family);
}
#todoInput::placeholder { color: var(--vscode-input-placeholderForeground); }
#todoInput:focus { border-color: var(--vscode-focusBorder); }
.btn-add {
  padding: 6px 14px; font-size: 13px; font-weight: 500; cursor: pointer; border: none; border-radius: 4px;
  background: var(--vscode-button-background); color: var(--vscode-button-foreground);
  transition: background 0.2s;
}
.btn-add:hover { background: var(--vscode-button-hoverBackground); }
.btn-add:active { transform: scale(0.98); }

.todo-list { list-style: none; }
.todo-list::-webkit-scrollbar { width: 8px; }
.todo-list::-webkit-scrollbar-thumb { background: var(--vscode-scrollbarSlider-background); border-radius: 4px; }
.todo-list::-webkit-scrollbar-thumb:hover { background: var(--vscode-scrollbarSlider-hoverBackground); }

.todo-item {
  padding: 10px 12px; min-height: 40px; display: flex; align-items: center; gap: 10px;
  border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border);
  position: relative; cursor: default; transition: background 0.15s;
  animation: slideIn 0.18s ease-out;
}
.todo-item:hover { background: var(--vscode-list-hoverBackground); }
.todo-item.important { background: var(--vscode-list-inactiveSelectionBackground, transparent); }

.todo-checkbox {
  width: 18px; height: 18px; flex-shrink: 0; border-radius: 4px; cursor: pointer;
  border: 1.5px solid var(--vscode-checkbox-border);
  background: var(--vscode-checkbox-background);
  display: flex; align-items: center; justify-content: center; transition: all 0.2s;
}
.todo-checkbox:hover { border-color: var(--vscode-checkbox-foreground); }
.todo-item.completed .todo-checkbox {
  background: var(--vscode-inputOption-activeBackground);
  border-color: var(--vscode-inputOption-activeBorder);
}
.todo-item.completed .todo-checkbox::after {
  content: '\2713'; color: var(--vscode-inputOption-activeForeground); font-size: 12px; font-weight: bold;
}

.todo-text {
  flex: 1; font-size: 13px; line-height: 1.6; word-break: break-word; padding: 2px 0;
  color: var(--vscode-foreground); cursor: text; user-select: none;
}
.todo-item.completed .todo-text { text-decoration: line-through; opacity: 0.55; }

.edit-input {
  flex: 1; font-size: 13px; padding: 2px 6px; border-radius: 3px; outline: none;
  background: var(--vscode-input-background); color: var(--vscode-input-foreground);
  border: 1px solid var(--vscode-focusBorder); font-family: var(--vscode-font-family);
}

.todo-actions { display: flex; gap: 4px; opacity: 0; transition: opacity 0.15s; }
.todo-item:hover .todo-actions { opacity: 1; }
.btn-star, .btn-delete {
  background: transparent; border: none; cursor: pointer; font-size: 13px; padding: 3px 6px; border-radius: 3px;
}
.btn-star { color: var(--vscode-descriptionForeground); }
.btn-star:hover { color: var(--vscode-charts-yellow, var(--vscode-charts-orange)); }
.todo-item.important .btn-star { color: var(--vscode-charts-yellow, var(--vscode-charts-orange)); opacity: 1; }
.todo-item.important .todo-actions { opacity: 1; }
.btn-delete { color: var(--vscode-errorForeground); }
.btn-delete:hover {
  background: var(--vscode-inputValidation-errorBackground);
  color: var(--vscode-inputValidation-errorForeground);
}

.group-header {
  padding: 8px 12px; font-size: 12px; font-weight: 600; cursor: pointer;
  color: var(--vscode-descriptionForeground);
  display: flex; align-items: center; gap: 6px; user-select: none;
  background: var(--vscode-sideBar-background);
  border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border);
}
.group-header:hover { color: var(--vscode-foreground); }
.chevron { display: inline-block; width: 12px; }

.todo-item.dragging { opacity: 0.4; }
.todo-item.drag-over { border-top: 2px solid var(--vscode-focusBorder); }

.widget-footer {
  padding: 10px; text-align: center;
  border-top: 1px solid var(--vscode-sideBarSectionHeader-border);
}
.btn-clear {
  padding: 5px 12px; font-size: 12px; font-weight: 500; cursor: pointer; border-radius: 4px;
  background: transparent; color: var(--vscode-foreground);
  border: 1px solid var(--vscode-button-border, var(--vscode-contrastBorder, transparent));
  transition: all 0.2s;
}
.btn-clear:hover:not(:disabled) {
  background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground);
}
.btn-clear:disabled { opacity: 0.5; cursor: not-allowed; }

.empty-state {
  text-align: center; padding: 60px 20px; font-size: 13px; line-height: 1.6;
  color: var(--vscode-descriptionForeground);
}
.empty-state::before {
  content: '\1F4CB'; display: block; font-size: 48px; margin-bottom: 12px; opacity: 0.3;
}

@keyframes slideIn {
  from { opacity: 0; transform: translateX(-10px); }
  to { opacity: 1; transform: translateX(0); }
}
```

- [ ] **Step 3: 逻辑单测回归**

Run: `node --test`
Expected: PASS（改的是前端文件，逻辑测试应保持全绿）。

- [ ] **Step 4: 手动验证（F5 扩展开发宿主）**

在开发宿主窗口**打开一个测试文件夹**（否则走无工作区分支），点开待办面板，依次验证：
1. 输入"任务A"回车 → 出现在列表，统计"总计 1 / 完成 0"。
2. 再加"任务B"、"任务C" → 新任务出现在顶部（C、B、A 顺序）。
3. 点某任务圆圈 → 该任务移入下方"已完成 (N)"分组，带删除线；统计完成数 +1。
4. 点"已完成 (N)"标题 → 分组折叠/展开，箭头在 ▸/▾ 间切换。
5. 悬停任务 → 右侧出现 🗑，点它删除该任务。
6. 点"清除已完成" → 已完成项全部消失；无已完成项时该按钮置灰。
7. 关闭并重开面板（或 `todolist.refresh`）→ 数据仍在。
8. 打开工作区根目录的 `.vscode/todos.json`，确认内容与界面一致（含 `important` 字段）。
Expected: 上述全部符合。

- [ ] **Step 5: Commit**

```bash
git add media/main.js media/styles.css
git commit -m "feat: render grouped todo list with add/complete/delete/clear + collapse"
```

---

### Task 6: 双击内联编辑（DOM，手动验证）

**Files:**
- Modify: `media/main.js`

**Interfaces:**
- Consumes: Task 5 的 `todos`、`setTodos`、`render`、`#content`。
- Produces: `startEdit(id, spanEl)`；在 `#content` 上新增 `dblclick` 委托。

- [ ] **Step 1: 新增编辑函数与事件**

在 `media/main.js` 的 `onContentClick` 函数**之后**插入：
```js
  function startEdit(id, span) {
    const todo = todos.find(t => t.id === id);
    if (!todo) return;
    const item = span.closest('.todo-item');
    if (item) item.draggable = false; // 编辑期间禁用拖拽

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'edit-input';
    input.value = todo.text;
    input.maxLength = 200;

    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      if (save) setTodos(T.editText(todos, id, input.value));
      else render();
    };
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));

    span.replaceWith(input);
    input.focus();
    input.select();
  }

  function onContentDblClick(e) {
    if (!loaded) return; // 初始加载完成前不进入编辑，避免竞态
    const span = e.target.closest('.todo-text');
    if (!span) return;
    const item = span.closest('.todo-item');
    if (!item) return;
    if (item.classList.contains('completed')) return; // 已完成不编辑
    startEdit(Number(item.dataset.id), span);
  }
```

在 `init()` 里，`$('content').addEventListener('click', onContentClick);` 之后追加：
```js
    $('content').addEventListener('dblclick', onContentDblClick);
```

- [ ] **Step 2: 逻辑单测回归**

Run: `node --test`
Expected: PASS。

- [ ] **Step 3: 手动验证（F5）**

1. 双击某未完成任务文字 → 变成输入框，光标聚焦且文字被选中。
2. 改文字后按 Enter → 保存新文字。
3. 双击另一任务，改文字后点别处（失焦）→ 保存。
4. 双击任务，清空后按 Enter → 保持原文字（视为取消，不删除）。
5. 双击任务，按 Esc → 取消，恢复原文字。
6. 双击已完成任务 → 不进入编辑。
7. 保存后查看 `.vscode/todos.json` → 文字已更新。
Expected: 全部符合。

- [ ] **Step 4: Commit**

```bash
git add media/main.js
git commit -m "feat: double-click inline editing of task text"
```

---

### Task 7: 标星（重要）与置顶（DOM，手动验证）

**Files:**
- Modify: `media/main.js`

**Interfaces:**
- Consumes: Task 5 的 `rowHtml`、`onContentClick`；`T.toggleImportant`、`T.incompleteView`（已实现置顶排序）。
- Produces: `rowHtml` 增加星标按钮；点击委托新增 `star` 分支。

- [ ] **Step 1: 更新 `rowHtml` 加入星标按钮**

把 `media/main.js` 里的 `rowHtml` 整体替换为：
```js
  function rowHtml(todo) {
    const cls = ['todo-item'];
    if (todo.completed) cls.push('completed');
    if (todo.important) cls.push('important');
    return `<li class="${cls.join(' ')}" data-id="${escapeHtml(String(todo.id))}">
      <div class="todo-checkbox" data-act="toggle" title="标记完成"></div>
      <span class="todo-text">${escapeHtml(todo.text)}</span>
      <div class="todo-actions">
        <button class="btn-star" data-act="star" title="标为重要">${todo.important ? '★' : '☆'}</button>
        <button class="btn-delete" data-act="delete" title="删除">🗑</button>
      </div>
    </li>`;
  }
```

- [ ] **Step 2: 在点击委托里处理 star**

把 `onContentClick` 末尾的分支：
```js
    if (act === 'toggle') setTodos(T.toggleCompleted(todos, id));
    else if (act === 'delete') setTodos(T.deleteTodo(todos, id));
```
替换为：
```js
    if (act === 'toggle') setTodos(T.toggleCompleted(todos, id));
    else if (act === 'delete') setTodos(T.deleteTodo(todos, id));
    else if (act === 'star') setTodos(T.toggleImportant(todos, id));
```

- [ ] **Step 3: 逻辑单测回归**

Run: `node --test`
Expected: PASS。

- [ ] **Step 4: 手动验证（F5）**

1. 悬停未完成任务 → 出现空心星 ☆；点击 → 变实心 ★，该任务**自动移到未完成组顶部**。
2. 再加一个星标任务 → 两个星标任务都在上方，普通任务在下。
3. 取消星标 → 星变空心，任务回到普通区（保持相对顺序）。
4. 已完成任务的星标状态保留但不影响排序。
5. 查看 `.vscode/todos.json` → `important` 字段随之变化。
Expected: 全部符合。

- [ ] **Step 5: Commit**

```bash
git add media/main.js
git commit -m "feat: star (important) toggle with pin-to-top"
```

---

### Task 8: 拖拽排序（DOM，手动验证）

**Files:**
- Modify: `media/main.js`

**Interfaces:**
- Consumes: Task 5 的 `rowHtml`、`setTodos`、`#content`；`T.reorder`（同组同级守卫已在逻辑层）。
- Produces: 每个 `<li>` 带 `draggable="true"`；`#content` 上新增 `dragstart/dragover/dragleave/drop/dragend` 委托。

- [ ] **Step 1: 让任务行可拖拽**

把 Task 7 版 `rowHtml` 的 `<li class="${cls.join(' ')}" data-id="${escapeHtml(String(todo.id))}">` 改为带 `draggable`：
```js
    return `<li class="${cls.join(' ')}" data-id="${escapeHtml(String(todo.id))}" draggable="${todo.completed ? 'false' : 'true'}">
```
（其余内容不变。）

- [ ] **Step 2: 新增拖拽处理并挂载**

在 `onContentDblClick` 之后插入：
```js
  let draggedId = null;

  function clearDragOver() {
    document.querySelectorAll('.todo-item.drag-over').forEach(el => el.classList.remove('drag-over'));
  }

  function onDragStart(e) {
    const item = e.target.closest('.todo-item');
    if (!item) return;
    draggedId = Number(item.dataset.id);
    item.classList.add('dragging');
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }

  function onDragOver(e) {
    const item = e.target.closest('.todo-item');
    if (!item || draggedId == null) return;
    e.preventDefault();
    clearDragOver();
    if (Number(item.dataset.id) !== draggedId) item.classList.add('drag-over');
  }

  function onDrop(e) {
    const item = e.target.closest('.todo-item');
    if (!item || draggedId == null) return;
    e.preventDefault();
    const targetId = Number(item.dataset.id);
    setTodos(T.reorder(todos, draggedId, targetId));
    draggedId = null;
  }

  function onDragEnd() {
    draggedId = null;
    clearDragOver();
    document.querySelectorAll('.todo-item.dragging').forEach(el => el.classList.remove('dragging'));
  }
```

在 `init()` 中 `$('content').addEventListener('dblclick', onContentDblClick);` 之后追加：
```js
    const content = $('content');
    content.addEventListener('dragstart', onDragStart);
    content.addEventListener('dragover', onDragOver);
    content.addEventListener('drop', onDrop);
    content.addEventListener('dragend', onDragEnd);
```

- [ ] **Step 3: 逻辑单测回归**

Run: `node --test`
Expected: PASS。

- [ ] **Step 4: 手动验证（F5）**

1. 准备 3 个普通未完成任务，拖动最下面一个到最上面 → 顺序改变，落点有高亮线提示。
2. 刷新/重开面板 → 新顺序保持（写入了 `.vscode/todos.json`）。
3. 尝试把普通任务拖到星标任务之上 → **不生效**（跨星级被拦截）。
4. 尝试把未完成任务拖进已完成组 → **不改变完成状态、不移动**。
5. 星标任务之间可互相拖动排序。
Expected: 全部符合。

- [ ] **Step 5: Commit**

```bash
git add media/main.js
git commit -m "feat: HTML5 drag-and-drop reordering within same group/tier"
```

---

### Task 9: 收尾 — 无工作区提示核对、文档

**Files:**
- Create: `D:\E\Self\todolist-pro\readme.md`
- Create: `D:\E\Self\todolist-pro\changelog.md`

**Interfaces:** 无新增接口。

- [ ] **Step 1: 无工作区分支手动验证**

关闭开发宿主里已打开的文件夹（File → Close Folder，处于"无文件夹"状态），点开待办面板：
1. 顶部出现"⚠ 未打开文件夹，任务仅临时保存"提示条。
2. 仍可添加/编辑任务（存于 webview state），但不会写文件。
Expected: 提示出现、无报错。

- [ ] **Step 2: 写 `readme.md`**

```markdown
# TodoList Pro - 分组待办清单

Microsoft To Do 风格的 VS Code 侧边栏待办插件。

## 特性
- 📂 未完成 / 已完成**分组**，已完成组可折叠
- ✏️ **双击**任务直接编辑
- ⭐ **标星**重要任务，自动置顶
- ↕️ **拖拽**排序（同组同级内）
- 💾 按项目保存到 `.vscode/todos.json`
- 🎨 主题自适应，融入 IDE

## 使用
1. 点击活动栏"待办事项"图标。
2. 输入框回车添加任务。
3. 点圆圈完成、双击文字编辑、悬停显示星标/删除。
4. 底部"清除已完成"一键清理。

## 开发
- 运行逻辑测试：`node --test`
- 调试：VS Code 打开本目录，按 F5 启动扩展开发宿主。

## 许可证
MIT
```

- [ ] **Step 3: 写 `changelog.md`**

```markdown
# 更新日志

## [0.1.0] - 2026-07-03
### 新增
- ✨ 首个版本
- ✅ 未完成/已完成分组，已完成组可折叠
- ✅ 双击内联编辑
- ✅ 标星重要任务并置顶
- ✅ 拖拽排序（同组同级）
- ✅ 添加/完成/删除/清除已完成
- ✅ 按项目存储、主题自适应、无工作区降级提示
```

- [ ] **Step 4: 全量回归**

Run: `node --test`
Expected: PASS（三个测试文件全绿）。

- [ ] **Step 5: Commit**

```bash
git add readme.md changelog.md
git commit -m "docs: add readme and changelog"
```

---

## 完成后的整体验收

- [ ] `node --test` 全绿（crud / views / reorder 三组）。
- [ ] F5 开发宿主：添加/完成/删除/双击编辑/标星置顶/拖拽/折叠/清除已完成 全部生效。
- [ ] 数据在面板重开、窗口重启后从 `.vscode/todos.json` 恢复；折叠状态在面板重开后保持。
- [ ] 明/暗主题样式均正常。
- [ ] 无工作区时有提示、不报错，Webview 控制台无 CSP 违规。
