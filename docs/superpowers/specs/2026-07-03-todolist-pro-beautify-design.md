# TodoList Pro — 美化设计（平铺列表）

- **日期**：2026-07-03
- **目标**：在保持「主题自适应、融入 IDE」前提下，对待办列表做视觉打磨，并放开**已完成任务的双击编辑**。
- **方向**：平铺列表行（**不做卡片化**）+ hover 仅背景变化；保留圆形复选框、重要项竖条、统计徽章、已完成弱化等打磨。
  - 注：初版曾尝试卡片化（圆角卡片 + 悬浮阴影），按用户反馈回退为平铺行、简化 hover。

## 视觉改动（`media/styles.css`）

- **平铺列表行**：`.todo-item` 保留 `border-bottom` 细分隔线，无卡片底色/圆角/阴影/外间距。
- **hover**：仅 `--vscode-list-hoverBackground` 背景变化，无上浮、无阴影。
- **圆形复选框**：`border-radius: 50%`；完成时用 `inputOption` 激活配对色填充 + 勾选 `checkPop` 缩放动画。
- **重要项**：行左侧 3px 强调色竖条（`--vscode-charts-yellow`，贯穿整行）+ 星标常显高亮。
- **统计 pill**：`总计 / 完成` 包成小徽章，数字蓝/绿。
- **拖拽落点**：`inset` 顶部 2px `focusBorder` 线（不占位、不跳动）。
- **动效**：仅保留 hover 的背景/颜色平滑过渡；**不做**入场滑入、勾号弹跳等动画（`render()` 全量重建 DOM，任何 CSS 动画都会在每次操作时整列表重播 → 点完成/取消完成时"跳一下"，故移除）。
- **约束**：全程只用 `--vscode-*` 变量（带回退），**不硬编码颜色**。

## 功能改动（`media/main.js`）

- 移除 `onContentDblClick` 中「已完成不编辑」判断，放开已完成任务双击编辑。
- 编辑框 `.edit-input` 无删除线，文字清晰；保存走纯函数 `T.editText`，**不改变完成状态**。
- 已完成任务仍 `draggable=false`（不参与拖拽排序）。
- **逻辑层 `todo-logic.js` 零改动**。

## 取舍（定稿）

- 布局：平铺行（细分隔线），非卡片。
- hover：背景变化（`list-hoverBackground`）。
- 复选框：正圆。
- 重要竖条：`charts-yellow`（回退 `charts-orange`），贯穿整行。

## 迭代补充（图标统一 + 标题精简）

### 图标统一（star / delete）
- 星标、删除从「Unicode ★/☆ + emoji 🗑」统一为**内联线性 SVG**（Feather 风格 star / trash-2），`stroke: currentColor` 跟随主题色，尺寸/线宽一致。
- 交互统一：hover 用 `--vscode-toolbar-hoverBackground` 淡方块底 + 各自强调色（星→`charts-yellow`，删→`errorForeground`）；重要项星标实心（`fill: currentColor`）。
- `main.js`：`onContentClick` 改用 `e.target.closest('[data-act]')` 取 act，兼容点到 SVG 子元素；`.icon` 加 `pointer-events: none` 双保险。

### 标题精简
- **约束**：单视图容器时 VS Code 把标题合并到 Sidebar 工具栏（系统 UI），webview 无法隐藏它，只能改文字（见 [Views 文档](https://code.visualstudio.com/api/ux-guidelines/views)）。
- **做法**：`package.json` 容器 `title` 从「待办事项」改为「我的待办」（与视图 `name` 一致 → 系统栏合并显示单个「我的待办」，去掉「待办事项:」前缀）；删除插件内部重复的 `<h1>✓ 我的待办</h1>`（连带对勾图标），顶部只留系统栏标题 + 统计 pill。

## 测试与风险

- 逻辑层（`todo-logic.js`）零改动 → 现有 27 个 `node:test` 全绿；已完成编辑复用 `editText`，不新增逻辑测试。
- `main.js`/`extension.js` 改动经 `node --check` 语法校验；SVG 与 `closest` 交互需在真实 VS Code（F5）明/暗主题各验一次。
