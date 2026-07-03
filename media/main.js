(function () {
  const vscode = acquireVsCodeApi();
  vscode.postMessage({ type: 'loadTodos' });
  window.addEventListener('message', () => {});
})();
