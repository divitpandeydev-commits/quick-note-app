// Pure mascot-expression logic (Week 2): every expression is bound to a real
// app state, never decoration. Priority: error > success > empty > idle, so a
// failure is never masked by a celebration and an empty list never looks busy.
export const EXPRESSIONS = ['idle', 'empty', 'success', 'error'];

// Legacy Week 1 mood names still map safely.
const LEGACY = { happy: 'idle', wow: 'success', sleepy: 'empty' };

export function normalizeExpression(mood) {
  if (EXPRESSIONS.includes(mood)) return mood;
  return LEGACY[mood] || 'idle';
}

/**
 * @param {{toastMood?: string|null, isEmpty?: boolean, isEditing?: boolean}} state
 * @returns {'idle'|'empty'|'success'|'error'}
 */
export function expressionForState({ toastMood = null, isEmpty = false, isEditing = false } = {}) {
  const toast = toastMood ? normalizeExpression(toastMood) : null;
  if (toast === 'error') return 'error';
  if (toast === 'success') return 'success';
  if (isEmpty && !isEditing) return 'empty';
  return 'idle';
}

export const EXPRESSION_LABELS = {
  idle: 'calm, breathing and blinking',
  empty: 'looking around an empty page',
  success: 'celebrating a saved note',
  error: 'worried — something needs attention',
};
