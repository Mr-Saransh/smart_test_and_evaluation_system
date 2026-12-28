import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GET, toast } from '../utils/api';
import { printed, download } from './pdf';
import './omr.css';
const fmt = (n) => (n == null ? '—' : Number(n).toFixed(2).replace(/\.00$/, ''));
function mean(list) {
  return list.length ? list.reduce((a, b) => a + Number(b), 0) / list.length : null;
}
function Print() {
  return (
    <button className="no-print" onClick={() => window.print()}>
      Print / Save PDF
    </button>
  );
}
function Table({ head, rows, size = 40 }) {
  const [page, to] = useState(0);
  const pages = Math.ceil(rows.length / size);
  const i = Math.min(page, Math.max(0, pages - 1));
  return (
    <>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, j) => (
              <tr key={j} className={Math.floor(j / size) !== i ? 'other' : ''}>
                {row.map((x, k) => (
                  <td key={k}>{x}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>No results yet</p>}
      {pages > 1 && (
        <div className="bar no-print">
          <button disabled={!i} onClick={() => to(i - 1)}>
            Previous
          </button>
          {i + 1} / {pages}
          <button disabled={i === pages - 1} onClick={() => to(i + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  );
}
function csv(rows) {
  const text = rows
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v ?? '')
              .replace(/^[\s]*[=+@-]/, (x) => (typeof v === 'number' ? x : "'" + x))
              .replaceAll('"', '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n');
  download('\ufeff' + text, 'scores.csv', 'text/csv;charset=utf-8');
}
function topics(items) {
  const groups = new Map();
  for (const { topic, status } of items) {
    if (!groups.has(topic))
      groups.set(topic, { topic, total: 0, correct: 0, incorrect: 0, blank: 0, invalid: 0 });
    const t = groups.get(topic);
    t.total++;
    t[status]++;
  }
  return [...groups.values()].sort((a, b) => a.correct / a.total - b.correct / b.total);
}
function Topics({ groups, plan }) {
  return (
    <>
      <h3>Topic performance</h3>
      <Table
        head={['Topic', 'Items', 'Correct', 'Wrong', 'Blank', 'Invalid', 'Accuracy', 'Correct / total']}
        rows={groups.map((t) => [
          t.topic,
          t.total,
          t.correct,
          t.incorrect,
          t.blank,
          t.invalid,
          t.total === t.blank ? '—' : fmt((t.correct * 100) / (t.total - t.blank)) + '%',
          <span>
            <meter min="0" max={t.total} value={t.correct} /> {fmt((t.correct * 100) / t.total)}%
          </span>,
        ])}
      />
      {plan && (
        <>
          <h3>Study plan</h3>
          {groups.map((t) => (
            <p key={t.topic}>
              <strong>{t.topic}</strong> ·{' '}
              {t.total < 3
                ? 'Too few questions to judge. Try three more examples.'
                : t.correct / t.total < 0.5
                  ? 'Priority revision. Review each missed question below, then solve five similar problems.'
                  : t.correct / t.total < 0.8
                    ? 'Practice. Redo skipped and incorrect items without notes tomorrow.'
                    : 'Strong on this paper. Review again in a week.'}
            </p>
          ))}
        </>
      )}
    </>
  );
}
export function Results({ e, rows, tab }) {
  const present = rows.filter((r) => r.request_id),
    scores = present.map((r) => r.score);
  const mid = Math.floor(scores.length / 2);
  const stats = e.paper.map((q) => ({ ...q, wrong: 0, skipped: 0, correct: 0 }));
  const answers = [];
  for (const r of present) {
    printed(e, r.paper_set).forEach((q, i) => {
      const s = stats[e.mapping[r.paper_set][i].i];
      const a = r.responses[i],
        status = a === q.answer ? 'correct' : a === '-' ? 'blank' : a === 'X' ? 'invalid' : 'incorrect';
      if (status === 'blank') s.skipped++;
      if (status === 'incorrect') s.wrong++;
      if (status === 'correct') s.correct++;
      answers.push({ topic: q.topic || e.subject, status });
    });
  }
  const head = [
    'Rank',
    'Student',
    'ID',
    'Set',
    'Marks',
    'Max',
    'Score %',
    'Accuracy %',
    'Correct',
    'Wrong',
    'Blank',
    'Invalid',
  ];
  const data = rows.map((r) => [
    r.rank || '—',
    r.full_name,
    r.public_id,
    r.paper_set,
    r.absent ? 'AB' : (r.score ?? 'Missing'),
    e.total_marks,
    fmt(r.counts?.percentage),
    fmt(r.counts?.accuracy),
    ...['correct', 'incorrect', 'blank', 'invalid'].map((k) => r.counts?.[k]),
  ]);
  const by = (k) => [...stats].sort((a, b) => b[k] - a[k])[0];
  return (
    <div className="panel">
      <div className="bar">
        <h2>{tab === 'Analytics' ? 'Paper analysis' : 'Scoreboard'}</h2>
        <Print />
        <button className="no-print" onClick={() => csv([head, ...data])}>
          Download CSV
        </button>
      </div>
      <p>
        Participation {fmt((100 * present.length) / rows.length)}% · Absence{' '}
        {fmt((100 * rows.filter((r) => r.absent).length) / rows.length)}% · Average {fmt(mean(scores))} ·
        Median {fmt(mean(scores.slice((scores.length - 1) >> 1, mid + 1)))} · Highest {fmt(scores[0])} ·
        Lowest {fmt(scores.at(-1))}
      </p>
      {tab === 'Results' ? (
        <>
          <p>Equal scores share rank. The next rank counts all preceding students.</p>
          <Table
            head={head}
            rows={data.map((row, i) =>
              row.map((v, k) =>
                k === 1 && e.stage === 'Published' ? (
                  <Link to={'/report/' + e.id + '?student_id=' + rows[i].student_id}>{v}</Link>
                ) : (
                  v
                ),
              ),
            )}
          />
        </>
      ) : !present.length ? (
        <p>Save a sheet to begin analysis.</p>
      ) : (
        <>
          <h3>Score distribution</h3>
          {[
            [-Infinity, 0],
            [0, 40],
            [40, 60],
            [60, 80],
            [80, Infinity],
          ].map(([a, b]) => {
            const n = present.filter((r) => r.counts.percentage >= a && r.counts.percentage < b).length;
            return (
              <p key={a}>
                {a === -Infinity ? 'Below zero' : a + '–' + Math.min(100, b) + '%'}{' '}
                <meter min="0" max={present.length} value={n} /> {n}
              </p>
            );
          })}
          <Topics groups={topics(answers)} />
          <h3>Question difficulty</h3>
          {by('wrong').wrong > 0 && <p>Most errors · {by('wrong').text}</p>}
          {by('skipped').skipped > 0 && <p>Most skipped · {by('skipped').text}</p>}
          <Table
            head={['Question', 'Wrong', 'Skipped', 'Difficulty (% not correct)']}
            rows={stats.map((q) => [
              q.text,
              q.wrong,
              q.skipped,
              fmt(100 - (100 * q.correct) / present.length),
            ])}
          />
        </>
      )}
    </div>
  );
}
export function Report({ r, back }) {
  return (
    <main className="omr" style={{ maxWidth: 960, margin: 'auto', padding: 14 }}>
      <div className="bar no-print">
        <button onClick={back}>← Back</button>
        <Print />
      </div>
      <h1>{r.title}</h1>
      <p>
        {r.full_name} · {r.subject} · {r.date} · OMR · Key v{r.version}
      </p>
      {r.absent ? (
        <h2>AB · Absent</h2>
      ) : (
        <>
          <div className="panel">
            <h2>
              {r.score} / {r.max} · {fmt(r.counts.percentage)}%
            </h2>
            <p>
              Rank {r.rank} · Batch average {fmt(r.average)} · Accuracy {fmt(r.counts.accuracy)}%
            </p>
            <p>
              {r.counts.correct} correct · {r.counts.incorrect} incorrect · {r.counts.blank} blank ·{' '}
              {r.counts.invalid} invalid
            </p>
            <Topics groups={topics(r.questions)} plan />
          </div>
          <div className="panel">
            <h2>Question review · Set {r.paper_set}</h2>
            {r.questions.map((q, i) => (
              <article key={q.id} className="line">
                <strong>
                  {i + 1}. {q.text}
                </strong>
                <p>
                  {q.options.map((v, j) => (
                    <span key={j} style={{ display: 'block' }}>
                      {'ABCD'[j]}. {v}
                    </span>
                  ))}
                </p>
                <p className={q.status}>
                  {q.status} · Selected {q.chosen === '-' ? 'Blank' : q.chosen === 'X' ? 'Invalid' : q.chosen}{' '}
                  · Correct {q.correct} · {q.marks} marks
                </p>
                {q.topic}
                {q.explanation && <p>{q.explanation}</p>}
              </article>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
export function Published() {
  const [rows, set] = useState([]);
  useEffect(() => {
    GET('/tests/omr/mine')
      .then(set)
      .catch((er) => toast(er.message));
  }, []);
  if (!rows.length) return null;
  return (
    <div className="omr">
      <details className="panel" open>
        <summary>Published paper exams · {rows.length}</summary>
        {rows.map((r) => (
          <p key={r.id + r.student_id}>
            <Link to={'/report/' + r.id + '?student_id=' + r.student_id}>
              {r.full_name} · {r.title} · {r.date} ·{' '}
              {r.absent ? 'AB' : r.score + ' / ' + r.total_marks + ' · Rank ' + r.rank}
            </Link>
          </p>
        ))}
      </details>
    </div>
  );
}
export function Trends() {
  const [list, set] = useState([]),
    [filters, filter] = useState({});
  useEffect(() => {
    let active = true;
    async function fetchRows() {
      const rows = [];
      while (active) {
        const page = await GET('/tests/omr/trends?offset=' + rows.length);
        rows.push(...page);
        if (page.length < 500) break;
      }
      if (active) set(rows.map((r) => ({ ...r, full_name: r.full_name + ' · ' + r.public_id })));
    }
    fetchRows().catch((er) => toast(er.message));
    return () => {
      active = false;
    };
  }, []);
  const shown = list.filter((r) =>
    Object.entries(filters).every(
      ([k, v]) => !v || (k === 'from' ? r.date >= v : k === 'to' ? r.date <= v : r[k] === v),
    ),
  );
  const graded = shown.filter((r) => r.pct != null);
  const offline = shown.filter((r) => r.exam_type === 'omr');
  const standings = new Map();
  for (const r of graded) {
    if (!standings.has(r.student_id)) standings.set(r.student_id, { name: r.full_name, scores: [] });
    standings.get(r.student_id).scores.push(r.pct);
  }
  const leaders = Array.from(standings.values(), (row) => ({
    ...row,
    average: +mean(row.scores).toFixed(2),
  })).sort((a, b) => b.average - a.average);
  const header = ['Date', 'Type', 'Batch', 'Subject', 'Exam', 'Student', 'Marks', 'Max', '%', 'Rank'];
  const data = shown.map((r) => [
    r.date,
    r.exam_type,
    r.batch,
    r.subject,
    r.title,
    r.full_name,
    r.absent ? 'AB' : r.score,
    r.max_marks,
    r.pct,
    r.rank,
  ]);
  return (
    <div className="panel">
      <h2>Academic trends</h2>
      <div className="fields no-print">
        {['batch', 'subject', 'title', 'exam_type', 'full_name', 'from', 'to'].map((k) => (
          <label key={k}>
            {k.replace('_', ' ')}
            {k === 'from' || k === 'to' ? (
              <input type="date" onChange={(ev) => filter({ ...filters, [k]: ev.target.value })} />
            ) : (
              <select onChange={(ev) => filter({ ...filters, [k]: ev.target.value })}>
                <option value="">All</option>
                {[...new Set(list.map((r) => r[k]))].filter(Boolean).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            )}
          </label>
        ))}
      </div>
      {['batch', 'subject'].map((k) => (
        <p key={k}>
          Mean percentage by {k} ·{' '}
          {[...new Set(graded.map((r) => r[k]))]
            .map((v) => v + ' ' + fmt(mean(graded.filter((r) => r[k] === v).map((r) => r.pct))) + '%')
            .join(' · ')}
        </p>
      ))}
      {offline.length > 0 && (
        <p>
          OMR participation · {offline.filter((r) => !r.absent).length} of {offline.length} ·{' '}
          {offline.filter((r) => r.absent).length} AB
        </p>
      )}
      <h3>Leaderboard · mean percentage per submission</h3>
      <Table
        head={['Rank', 'Student', 'Submissions', 'Mean %']}
        rows={leaders.map((r) => [
          leaders.findIndex((l) => l.average === r.average) + 1,
          r.name,
          r.scores.length,
          r.average,
        ])}
      />
      <h3>Examination history</h3>
      <Print />{' '}
      <button className="no-print" onClick={() => csv([header, ...data])}>
        CSV
      </button>
      <Table head={header} rows={data} />
    </div>
  );
}
