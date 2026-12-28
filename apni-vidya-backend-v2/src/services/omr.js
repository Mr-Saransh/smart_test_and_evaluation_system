const { createHash } = require('crypto');
const letters = 'ABCD';
const list = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
function shuffle(items, salt) {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j =
      createHash('sha256')
        .update(salt + ':' + i)
        .digest()
        .readUInt32BE() %
      (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function mappings(id, paper, sets) {
  return Object.fromEntries(
    sets.map((set) => [
      set,
      shuffle(
        paper.map((q, i) => {
          const order = shuffle([0, 1, 2, 3], id + set + q.id);
          return { id: q.id, i, order, correct: letters[order.indexOf(q.correct_index)] };
        }),
        id + set,
      ),
    ]),
  );
}
// Immutable version 1. Array order identifies each digit, label and printed number.
function layout(id, count) {
  const point = (x, y) => [x / 1240, y / 1754];
  return {
    version: 1,
    width: 1240,
    height: 1754,
    radius: 15,
    markers: [point(89, 89), point(1151, 89), point(1151, 1665), point(89, 1665)],
    qr: point(911, 315),
    size: 192,
    digits: list(6, (i) => list(10, (j) => point(179 + i * 57, 405 + j * 38))),
    sets: list(4, (i) => point(604 + i * 61, 481)),
    pages: list(Math.ceil(count / 80), (p) => ({
      number: p + 1,
      code: 'AV1/' + id + '/' + (p + 1),
      rows: list(Math.min(80, count - p * 80), (i) =>
        list(4, (j) => point(211 + Math.floor(i / 20) * 251 + j * 45, 858 + (i % 20) * 40)),
      ),
    })),
  };
}
function grade(e, set, responses, key) {
  const counts = { correct: 0, incorrect: 0, blank: 0, invalid: 0 };
  const answers = {};
  const questions = e.mapping[set].map(({ id, i, order }, j) => {
    const q = e.paper[i],
      chosen = responses[j],
      correct = letters[order.indexOf(letters.indexOf(key[i]))];
    const status =
      chosen === '-' ? 'blank' : chosen === 'X' ? 'invalid' : chosen === correct ? 'correct' : 'incorrect';
    counts[status]++;
    answers[id] = letters.includes(chosen) ? order[letters.indexOf(chosen)] : null;
    const marks =
      status === 'correct'
        ? +e.marks_per_question
        : status === 'incorrect' || (status === 'invalid' && e.penalize_invalid)
          ? -e.negative_marks_per_question
          : 0;
    return {
      id,
      text: q.text,
      topic: q.topic || e.subject,
      explanation: q.explanation,
      options: order.map((k) => q.options[k]),
      chosen,
      correct,
      status,
      marks,
    };
  });
  const attempted = responses.length - counts.blank;
  // Configuration accepts at most three fractional digits. Compute in thousandths.
  const unit = Math.round(1000 * e.marks_per_question),
    penalty = Math.round(1000 * e.negative_marks_per_question);
  const score =
    (counts.correct * unit - (counts.incorrect + (e.penalize_invalid ? counts.invalid : 0)) * penalty) / 1000;
  const max = (unit * responses.length) / 1000;
  return {
    score,
    max,
    answers,
    questions,
    counts: {
      ...counts,
      attempted,
      percentage: (100 * score) / max,
      accuracy: attempted ? (100 * counts.correct) / attempted : 0,
    },
  };
}
module.exports = { layout, mappings, grade, letters };
