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
