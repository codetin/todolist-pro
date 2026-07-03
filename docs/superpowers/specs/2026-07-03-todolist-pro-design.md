# TodoList Pro — 设计文档

- **日期**：2026-07-03
- **位置**：`D:\E\Self\todolist-pro\`
- **形态**：VS Code 活动栏图标 → Webview 侧边栏插件
- **参考**：`icecoconutstudio.todolist-widget`（按项目存储 + Webview 侧边栏），交互向 Microsoft To Do 靠拢

## 1. 目标

做一个 Microsoft To Do 风格的侧边栏待办插件：

- 未完成 / 已完成**分组**展示，已完成组**可折叠**
- **双击任务**直接内联编辑
- 支持**标星（重要）**，星标项自动置顶
- 支持**拖拽排序**
- 按项目存储（每个工作区一份 `.vscode/todos.json`）
- 主题自适应，完美融入 IDE

不做（YAGNI）：截止日期、提醒、多清单、全局清单、云同步。

## 2. 架构

宿主逻辑与前端资源分离（相比参考插件的单文件全内联，更易维护、更安全）。

```
todolist-pro/
├── package.json          # 清单：viewsContainers / views / commands
├── extension.js          # 宿主侧：激活、WebviewViewProvider、读写 todos.json、生成带 CSP 的 HTML 外壳
├── media/
│   ├── main.js           # 前端：状态、渲染、交互（添加/编辑/完成/删除/星标/拖拽/折叠）
│   └── styles.css        # 全部样式，用 --vscode-* 变量适配主题
├── icon/
│   └── todolist-logo.png # 活动栏/商店图标（可复用参考插件图标或另配）
├── readme.md
└── changelog.md
```

**职责边界**
- `extension.js`（宿主）：只做注册视图、文件读写、拼装 HTML 外壳（注入 `webview.asWebviewUri` 得到的 js/css 地址 + CSP nonce）。不含任何 UI 逻辑。
- `media/main.js`（前端）：唯一负责状态与渲染。通过 `postMessage` 与宿主通信。
- `media/styles.css`：纯样式，零逻辑。

**通信协议（postMessage）**

| 方向 | type | 载荷 | 说明 |
|---|---|---|---|
| 前端 → 宿主 | `loadTodos` | — | 请求加载数据 |
| 前端 → 宿主 | `saveTodos` | `{ todos }` | 全量保存到文件 |
| 宿主 → 前端 | `loadedTodos` | `{ todos }` | 回传文件中的数据 |
| 宿主 → 前端 | `noWorkspace` | — | 未打开文件夹，提示降级为内存态 |

## 3. 数据模型

`.vscode/todos.json` —— 一个任务对象数组，**数组下标即顺序**：

```jsonc
[
  {
    "id": 1751520000000,     // 唯一 id（时间戳 + 递增计数，避免同毫秒碰撞）
    "text": "任务内容",
    "completed": false,
    "important": false,       // 标星
    "createdAt": "2026-07-03T08:00:00.000Z"
  }
]
```

- 无 `order` 字段，顺序由数组位置表达；拖拽即重排数组。
- 读取时对缺字段做容错（老数据缺 `important` 视为 `false`）。

## 4. 界面与交互

```
┌─────────────────────────────┐
│ ✓ 我的待办    总计 5 · 完成 2 │  头部 + 统计
├─────────────────────────────┤
│ [ 添加新的待办…      ] [添加] │  输入框，Enter 添加
├─────────────────────────────┤
│ ○ ★ 重要任务            🗑   │  未完成组（星标项在上）
│ ○   普通任务            🗑   │   · 圆圈=完成
│ ○   可拖拽调整顺序      🗑   │   · 双击文字=内联编辑
│                             │   · 悬停显示 星标/删除
│ ▸ 已完成 (2)                │  可折叠分组标题
│   ✓ ~~已完成的任务~~    🗑   │   · 删除线 + 半透明
├─────────────────────────────┤
│              [清除已完成]     │  底部
└─────────────────────────────┘
```

**交互清单**
- **添加**：输入框 `Enter` 或点"添加" → 新任务插入未完成组顶部（数组头部）。空白不添加，`maxlength=200`。
- **完成/取消**：点左侧圆圈切换 `completed`，任务在未完成组与已完成组之间移动。
- **编辑**：双击任务文字 → 原地变 `<input>`，预填当前文字并选中；`Enter` 或 `blur` 保存，`Esc` 取消；保存后为空则视为取消（不删除原任务）。编辑期间该行不响应拖拽/完成。
- **标星**：悬停行出现星标按钮，点击切换 `important`。
- **删除**：悬停行出现 🗑，点击直接删除（单个删除不二次确认）。
- **折叠**：点"已完成 (N)"标题展开/收起已完成组；折叠状态存入 `vscode.setState`（不写文件，属 UI 偏好）。
- **清除已完成**：底部按钮，删除所有 `completed` 项；无已完成项时禁用。因 Webview 不支持 `confirm()`，此处**不使用** `confirm`，改为按钮直接执行（这是参考插件的一个隐患，本项目规避）。

## 5. 排序逻辑

- **未完成组**显示顺序 = 对未完成项做**稳定排序**，键为 `important` 降序；即**星标项浮到顶部**，星标内部与非星标内部各自保持数组顺序。
- **拖拽**只在"同一分组、同一星级"内生效：拖动改动底层数组位置，稳定排序保证星标始终在上。跨分组/跨星级的拖拽落点被忽略（不改变 `completed`/`important`，只由圆圈和星标按钮改状态）。
- **已完成组**按数组顺序展示，不参与拖拽。
- 拖拽用原生 HTML5 DnD（`draggable` + `dragstart`/`dragover`/`drop`），不引第三方库。

## 6. 安全与健壮性

- 任务文字渲染统一走 `escapeHtml`（`textContent` → `innerHTML`），防注入。
- Webview 开启 CSP，`script-src 'nonce-...'`；`main.js` 带 nonce 加载，禁内联脚本。
- 资源经 `webview.asWebviewUri` 引用，`localResourceRoots` 限定到 `media/`。
- **无工作区降级**：`workspaceFolders` 为空时，宿主发 `noWorkspace`，前端顶部显示提示条并仅用 `vscode.setState` 保存（关闭窗口可能丢失）。这是参考插件未处理、本项目补齐的点。
- 保存失败（如只读磁盘）时宿主 `try/catch` 并 `console.error`，不崩溃。

## 7. package.json 关键字段

- `name`: `todolist-pro`，`publisher`: `self`，`version`: `0.1.0`
- `engines.vscode`: `^1.60.0`
- `activationEvents`: `["onView:todolistView"]`
- `contributes`:
  - `viewsContainers.activitybar`: 容器 `todolist-sidebar`，图标 `$(checklist)`，标题"待办事项"
  - `views.todolist-sidebar`: 一个 `webview` 视图，`id: todolistView`，`name: 我的待办`
  - `commands`: `todolist.refresh`（刷新，图标 `$(refresh)`）

## 8. 里程碑（供实现计划参考）

1. 脚手架：`package.json` + 空 `extension.js` + `media/` + 图标，能激活并显示空面板。
2. 宿主侧：WebviewViewProvider、CSP+nonce 外壳、`loadTodos`/`saveTodos` 文件读写、无工作区降级。
3. 前端骨架：状态模型、`escapeHtml`、渲染未完成组、添加/完成/删除、统计。
4. 分组与折叠：已完成组 + 可折叠 + 折叠状态持久化 + 清除已完成。
5. 双击内联编辑。
6. 标星 + 星标置顶排序。
7. 拖拽排序（同组同星级）。
8. 打磨：动画、空状态、readme/changelog。

## 9. 验收标准

- 添加/完成/删除/编辑/标星/拖拽/清除已完成均生效，且刷新后（重开面板/窗口）数据从 `.vscode/todos.json` 恢复。
- 已完成组可折叠，折叠状态在面板重开后保持。
- 星标项稳定置顶；拖拽在同组同星级内正确重排。
- 明/暗主题下样式均正常。
- 无工作区时有提示，不报错。
