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

  const api = { addTodo, toggleCompleted, editText, deleteTodo, stats, normalize, incompleteView, completeView, toggleImportant, clearCompleted, reorder };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.TodoLogic = api;
  }
})(typeof self !== 'undefined' ? self : this);
