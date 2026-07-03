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
