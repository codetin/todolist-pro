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
