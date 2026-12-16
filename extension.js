const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const T = require('./media/todo-logic');

function activate(context) {
  const provider = new TodoListViewProvider(context.extensionUri);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('todolistMaxView', provider)
  );
  context.subscriptions.push(
    vscode.commands.registerCommand('todolistMax.refresh', () => provider.refresh()),
    vscode.commands.registerCommand('todolistMax.addFromSelection', () => provider.addFromSelection())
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
    this._temporaryTodos = [];
    this._pendingAdditions = [];
  }

  resolveWebviewView(webviewView) {
    this._view = webviewView;
    webviewView.onDidDispose(() => {
      if (this._view === webviewView) this._view = undefined;
    });
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this._extensionUri, 'media')]
    };
    webviewView.webview.onDidReceiveMessage((msg) => {
      switch (msg.type) {
        case 'loadTodos': this._sendTodos(); break;
        case 'saveTodos':
          // 侧栏失焦保存时，可能还没收到刚从编辑器添加的条目。
          this._saveTodos([...this._pendingAdditions, ...msg.todos]);
          break;
        case 'addedTodo':
          this._pendingAdditions = this._pendingAdditions.filter(t => t.id !== msg.id);
          break;
        case 'openSource': return this._openSource(msg.id);
      }
    });
    webviewView.webview.html = this._getHtml(webviewView.webview);
  }

  refresh() {
    if (this._view) this._view.webview.html = this._getHtml(this._view.webview);
  }

  addFromSelection() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;
    const { document, selection } = editor;
    const todos = this._readTodos();
    if (!todos) return;
    let id = Date.now() * 1000;
    while (todos.some(t => t.id === id)) id++;
    const source = {
      uri: document.uri.toString(),
      name: path.posix.basename(document.uri.path),
      line: selection.start.line + 1
    };
    const next = T.addFromSelection(todos, document.getText(selection), source, id, new Date().toISOString());
    if (next === todos) {
      vscode.window.showInformationMessage('请先选中非空文本。');
      return;
    }
    if (!this._saveTodos(next)) return;
    if (this._view) {
      const todo = next[0];
      this._pendingAdditions.unshift(todo);
      this._view.webview.postMessage({ type: 'addTodo', todo });
    }
    vscode.window.setStatusBarMessage('已添加待办 · ' + source.name + ':' + source.line, 2500);
  }

  async _openSource(id) {
    const todos = this._readTodos();
    const todo = todos && todos.find(t => t.id === id);
    if (!todo || !todo.source) return;
    try {
      const { uri, line } = todo.source;
      const target = vscode.Uri.parse(uri, true);
      let doc = vscode.workspace.textDocuments.find(d => d.uri.toString() === uri);
      if (!doc) {
        if (target.scheme !== 'file' && target.scheme !== 'vscode-remote') {
          throw new Error('原始文档已关闭，请重新打开后再试。');
        }
        doc = await vscode.workspace.openTextDocument(target);
      }
      const row = Math.min(line, doc.lineCount) - 1;
      await vscode.window.showTextDocument(doc, { selection: new vscode.Range(row, 0, row, 0) });
    } catch (e) {
      vscode.window.showWarningMessage('无法跳转到 ' + todo.source.name + '，' + e.message);
    }
  }

  _readTodos() {
    const file = todoFilePath();
    if (!file) return this._temporaryTodos;
    try {
      if (!fs.existsSync(file)) return [];
      const todos = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!Array.isArray(todos)) throw new Error('应为数组');
      return T.normalize(todos);
    } catch (e) {
      vscode.window.showErrorMessage('读取 .vscode/todos.json 失败，' + e.message);
      return null;
    }
  }

  _sendTodos() {
    const todos = this._readTodos();
    if (!todos) return;
    this._pendingAdditions = [];
    this._view.webview.postMessage({ type: 'loadedTodos', todos, noWorkspace: !todoFilePath() });
  }

  _saveTodos(todos) {
    const file = todoFilePath();
    if (!file) {
      this._temporaryTodos = todos;
      return true;
    }
    try {
      const dir = path.dirname(file);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(todos, null, 2));
      return true;
    } catch (e) {
      vscode.window.showErrorMessage('保存 .vscode/todos.json 失败，' + e.message);
      return false;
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
    <div class="stats">
      <span>总计 <strong id="totalCount">0</strong></span>
      <span class="completed-stat">完成 <strong id="completedCount">0</strong></span>
    </div>
  </div>
  <div id="noWorkspace" class="no-workspace" hidden>⚠ 未打开文件夹，任务仅临时保存</div>
  <div class="add-todo">
    <input type="text" id="todoInput" placeholder="输入待办标题…" maxlength="200">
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
