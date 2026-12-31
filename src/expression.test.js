import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXPRESSIONS, normalizeExpression, expressionForState } from './expression.js';

test('expressionForState defaults to idle', () => {
  assert.equal(expressionForState(), 'idle');
  assert.equal(expressionForState({}), 'idle');
});
test('empty list shows the empty expression, unless editing', () => {
  assert.equal(expressionForState({ isEmpty: true }), 'empty');
  assert.equal(expressionForState({ isEmpty: true, isEditing: true }), 'idle');
});
test('success toast celebrates, error toast outranks everything', () => {
  assert.equal(expressionForState({ toastMood: 'success', isEmpty: true }), 'success');
  assert.equal(expressionForState({ toastMood: 'error', isEmpty: true }), 'error');
});
test('legacy moods map and unknown moods fall back to idle', () => {
  assert.equal(normalizeExpression('wow'), 'success');
  assert.equal(normalizeExpression('sleepy'), 'empty');
  assert.equal(normalizeExpression('happy'), 'idle');
  assert.equal(normalizeExpression('banana'), 'idle');
  assert.deepEqual(EXPRESSIONS, ['idle', 'empty', 'success', 'error']);
});
