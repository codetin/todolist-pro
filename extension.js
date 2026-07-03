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
