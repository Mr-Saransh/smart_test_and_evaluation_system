const { mappings, layout, grade } = require('../src/services/omr');
const paper = Array.from({ length: 12 }, (_, i) => ({
  id: 'q' + i,
  options: ['a', 'b', 'c', 'd'],
  correct_index: i % 4,
}));
const key = 'ABCD'.repeat(3);
const e = {
  paper,
  mapping: mappings('fixed', paper, [...'ABCD']),
  marks_per_question: 1.125,
  negative_marks_per_question: 0.125,
};
test.each([...'ABCD'])('stable mapping and decimal scoring for set %s', (set) => {
  const m = e.mapping[set];
  expect(m).toEqual(mappings('fixed', paper, [set])[set]);
  expect(new Set(m.map((q) => q.i)).size).toBe(12);
  expect(m.map((q) => q.i)).not.toEqual(paper.map((_, i) => i));
  const exact = m.map((q) => q.correct).join('');
  expect(grade(e, set, exact, key).score).toBe(13.5);
  expect(grade(e, set, '-'.repeat(12), key).counts.blank).toBe(12);
  expect(grade(e, set, 'X'.repeat(12), key).score).toBe(0);
  expect(grade({ ...e, penalize_invalid: true }, set, 'X'.repeat(12), key).score).toBe(-1.5);
  expect(grade(e, set, exact, 'BCDA'.repeat(3)).score).toBe(-1.5);
});
test('layout pages preserve geometry and unique codes', () => {
  const l = layout('exam', 161);
  expect(l.pages.map((p) => p.rows.length)).toEqual([80, 80, 1]);
  expect(new Set(l.pages.map((p) => p.code)).size).toBe(3);
  expect(l.digits.map((d) => d.length)).toEqual([10, 10, 10, 10, 10, 10]);
});
