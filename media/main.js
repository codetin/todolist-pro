(function () {
  'use strict';
  const vscode = acquireVsCodeApi();
  const T = window.TodoLogic;

  let todos = [];
  let collapsed = false; // 已完成组是否折叠
  let seq = 0;
  let loaded = false;    // 初始 loadTodos 回包到达前，禁止写文件/接受本地改动

  const $ = (id) => document.getElementById(id);

  const STAR_SVG = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
  const TRASH_SVG = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>';

  function newId() {
    seq = (seq + 1) % 1000;
    return Date.now() * 1000 + seq;
  }

  function persistState() {
    vscode.setState({ todos, collapsed });
  }

  function setTodos(next) {
    if (!loaded) return; // 初始加载完成前不接受改动，避免竞态覆盖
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
    return `<li class="${cls.join(' ')}" data-id="${escapeHtml(String(todo.id))}" draggable="${todo.completed ? 'false' : 'true'}">
      <div class="todo-checkbox" data-act="toggle" title="标记完成"></div>
      <span class="todo-text">${escapeHtml(todo.text)}</span>
      <div class="todo-actions">
        <button class="btn-star" data-act="star" title="${todo.important ? '取消重要' : '标为重要'}">${STAR_SVG}</button>
        <button class="btn-delete" data-act="delete" title="删除">${TRASH_SVG}</button>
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
    const actEl = e.target.closest('[data-act]');
    const act = actEl ? actEl.dataset.act : null;
    if (act === 'toggle') setTodos(T.toggleCompleted(todos, id));
    else if (act === 'delete') setTodos(T.deleteTodo(todos, id));
    else if (act === 'star') setTodos(T.toggleImportant(todos, id));
  }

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
    startEdit(Number(item.dataset.id), span);
  }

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

  // --- host messages ---
  window.addEventListener('message', (e) => {
    const m = e.data;
    if (m.type === 'loadedTodos') {
      if (!loaded) {
        todos = T.normalize(m.todos);
        loaded = true;
        persistState();
        render();
        $('addBtn').disabled = false;
        $('todoInput').disabled = false;
      }
    } else if (m.type === 'noWorkspace') {
      loaded = true;
      $('addBtn').disabled = false;
      $('todoInput').disabled = false;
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
    $('addBtn').disabled = true;
    $('todoInput').disabled = true;
    vscode.postMessage({ type: 'loadTodos' });

    $('addBtn').addEventListener('click', addTodo);
    $('todoInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') addTodo(); });
    $('clearCompleted').addEventListener('click', onClearCompleted);
    $('content').addEventListener('click', onContentClick);
    $('content').addEventListener('dblclick', onContentDblClick);
    const content = $('content');
    content.addEventListener('dragstart', onDragStart);
    content.addEventListener('dragover', onDragOver);
    content.addEventListener('drop', onDrop);
    content.addEventListener('dragend', onDragEnd);
  }

  init();
})();
