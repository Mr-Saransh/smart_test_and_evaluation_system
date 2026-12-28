const round = n => Math.round(n * 10) / 10;
const percent = (n, d) => d > 0 ? round(100 * n / d) : null;

// A Wilson interval stays bounded even when all answers are right or wrong.
// Only label a topic when the interval excludes the 50% midpoint.
function topicEvidence(correct, attempts) {
  if (!attempts) return { low: null, high: null, label: 'insufficient' };
  const z = 1.96;
  const p = correct / attempts;
  const center = p + z ** 2 / (2 * attempts);
  const radius = z * Math.sqrt((p * (1 - p) + z ** 2 / (4 * attempts)) / attempts);
  const scale = 1 + z ** 2 / attempts;
  const low = (center - radius) / scale;
  const high = (center + radius) / scale;
  const label = low > .5 ? 'strength' : high < .5 ? 'weakness' : attempts < 4 ? 'insufficient' : 'mixed';
  return { low: round(100 * low), high: round(100 * high), label };
}

function analyseAnswers(questions, subject) {
  const groups = new Map();
  let attempted = 0, correct = 0, invalid = 0;
  let total = 0;
  for (const [index, q] of questions.entries()) {
    if (q.status === 'written') continue;
    total++;
    const topic = q.topic?.trim() || q.chapter?.trim() || q.subject || subject || 'General';
    const name = q.subject && q.subject !== subject && topic !== q.subject ? q.subject + ' · ' + topic : topic;
    if (!groups.has(name)) groups.set(name, { name, correct: 0, attempted: 0, total: 0, review: [] });
    const row = groups.get(name);
    row.total++;
    if (q.status !== 'correct' && row.review.length < 3) row.review.push(index + 1);
    if (q.status === 'blank' || q.status === 'skipped') continue;
    row.attempted++;
    attempted++;
    if (q.status === 'invalid') invalid++;
    if (q.status === 'correct') {
      correct++;
      row.correct++;
    }
  }
  const topics = [...groups.values()].map(row => ({
    ...row,
    accuracy: percent(row.correct, row.attempted),
    ...topicEvidence(row.correct, row.attempted),
  })).sort((a,b) => (b.total-b.correct) - (a.total-a.correct) || a.correct/a.total - b.correct/b.total);
  const guidance = [];
  if (invalid) guidance.push('Check ' + invalid + ' invalid OMR ' + (invalid === 1 ? 'response' : 'responses') + '. Fill only one bubble per question.');
  for (const t of topics.filter(t => t.correct < t.total).slice(0, 2)) {
    const missed = t.attempted - t.correct;
    const skipped = t.total - t.attempted;
    const actions = [];
    if (missed) actions.push('Review ' + missed + ' incorrect or invalid answer' + (missed === 1 ? '' : 's') + ' against the key.');
    if (skipped) actions.push('Try the ' + skipped + ' skipped question' + (skipped === 1 ? '' : 's') + ' without a timer.');
    actions.push('Start with ' + t.review.map(n => 'Q' + n).join(', ') + '.');
    guidance.push(t.name + ' — ' + actions.join(' '));
  }
  if (!guidance.length && correct) guidance.push('All answers were correct. Try a harder set on the same topics to check consistency.');
  return { attempted, correct, total, accuracy: percent(correct, attempted),
    coverage: percent(attempted, total), topics, guidance };
}

// History is newest first, one result per previous test. Use unrounded scores
// for changes and the index, retaining any negative marks in the score series.
function progression(current, history) {
  const valid = r => r.score != null && Number.isFinite(+r.score) && +r.max_marks > 0;
  if (!valid(current)) return { readiness: null, change: null, series: [] };
  const tests = [current, ...history.filter(valid).slice(0,4)].reverse();
  const scores = tests.map(r => 100 * Number(r.score) / Number(r.max_marks));
  const n = tests.length;
  const weighted = scores.reduce((sum, x, i) => sum + (i + 1) * Math.max(0, Math.min(100, x)), 0);
  return {
    readiness: n > 1 ? round(weighted / (n * (n + 1) / 2)) : null,
    change: n > 1 ? round(scores[n-1] - scores[n-2]) : null,
    series: tests.map((r, i) => ({ title: r.title, score: round(scores[i]) })),
  };
}

async function studentAnalytics(db, test, sub, questions) {
  // Never return other students' identifiers, answers or individual scores.
  const { rows: [peers] } = await db.query(
    `WITH latest AS (
       SELECT DISTINCT ON (student_id) 100.0 * score / max_marks AS pct
       FROM test_submissions
       WHERE test_id=$1 AND student_id<>$2 AND score IS NOT NULL AND max_marks>0
       ORDER BY student_id, attempt_number DESC
     )
     SELECT count(*)::int AS count, round(avg(pct),1)::float8 AS average,
            count(*) FILTER (WHERE pct < 100.0 * $3::numeric / NULLIF($4::numeric,0))::int AS lower
     FROM latest`,
    [test.id, sub.student_id, sub.score, sub.max_marks],
  );
  const { rows: history } = await db.query(
    `SELECT * FROM (
       SELECT DISTINCT ON (t.id) t.title, s.score, s.max_marks, s.submitted_at, t.id
       FROM test_submissions s JOIN tests t ON t.id=s.test_id
       WHERE s.student_id=$1 AND t.institute_id=$2 AND t.batch_id=$3 AND t.is_published
         AND t.subject IS NOT DISTINCT FROM $4 AND t.id<>$5 AND s.submitted_at<$6
         AND s.max_marks>0 AND s.score IS NOT NULL
       ORDER BY t.id, s.attempt_number DESC
     ) recent ORDER BY submitted_at DESC,id LIMIT 4`,
    [sub.student_id, test.institute_id, test.batch_id, test.subject, test.id, sub.submitted_at],
  );
  const answers = analyseAnswers(questions, test.subject);
  const duration = sub.elapsed_sec > 0 ? sub.elapsed_sec : sub.time_taken_min * 60;
  const timed = test.exam_type === 'online' && duration > 0;
  const speed = timed && questions.length ? round(duration / questions.length) : null;
  return {
    ...answers, ...progression({ ...sub, title: test.title }, history),
    speed, approximate: timed && !(sub.elapsed_sec > 0), rank: sub.rank, format: test.exam_type === 'omr' ? 'OMR' : 'CBT',
    peerCount: peers.count, peerMean: peers.average,
    peersBelow: sub.max_marks > 0 ? percent(peers.lower, peers.count) : null,
  };
}

module.exports = { studentAnalytics, analyseAnswers, progression, topicEvidence };
