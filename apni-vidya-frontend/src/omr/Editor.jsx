import React, { useState, useEffect } from 'react';
import { GET, POST, toast } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { extract } from './documents';
const abc = [...'ABCD'];
function question(q = {}) {
  return {
    id: q.id?.startsWith('extracted_') ? undefined : q.id,
    text: q.text || '',
    topic: q.topic || '',
    explanation: q.explanation || '',
    options: abc.map((_, j) => q.options?.[j] || ''),
    correct_index:
      q.correct_index >= 0 && q.correct_index < 4 && q.options?.length === 4 ? q.correct_index : null,
  };
}
function valid(q) {
  return (
    q.text.trim() &&
    q.options.every((x) => x.trim()) &&
    new Set(q.options.map((x) => x.trim().toLowerCase())).size === 4 &&
    q.correct_index != null
  );
}
export default function Editor({ exam: e, batches, done }) {
  const { institute } = useAuth();
  const [d, set] = useState({
    title: e?.title || '',
    batch_id: e?.batch_id || batches[0]?.id || '',
    subject: e?.subject || '',
    date: e?.date || '',
    duration_min: e?.duration_min || 45,
    marks: +(e?.marks_per_question ?? 1),
    negative: +(e?.negative_marks_per_question ?? 0),
    penalize: e?.penalize_invalid || false,
    sets: e?.sets || ['A'],
    paper: e?.paper || [],
    revision: e?.revision,
  });
  const [text, type] = useState(''),
    [bank, show] = useState([]),
    [busy, wait] = useState(false);
  const change = (key, value) => set((old) => ({ ...old, [key]: value }));
  const list = d.paper,
    savePaper = (p) => change('paper', p);
  const add = (qs) => savePaper([...list, ...qs.map(question)]);
  const update = (i, patch) => savePaper(list.map((q, j) => (i === j ? { ...q, ...patch } : q)));
  const move = (i, j) => {
    const a = list.slice();
    a.splice(j, 0, ...a.splice(i, 1));
    savePaper(a);
  };
  async function run(fn) {
    wait(true);
    try {
      await fn();
    } catch (err) {
      toast(err.message);
    } finally {
      wait(false);
    }
  }
  function load(file) {
    run(async () => {
      const qs = await extract(file, file ? '' : text, d.subject);
      if (!qs.length) throw Error('No questions found. Check the source or add them manually.');
      add(qs);
      type('');
      toast('Check all extracted questions and answers before printing.', 'success');
    });
  }
  useEffect(() => {
    if (!d.batch_id && batches[0]) change('batch_id', batches[0].id);
  }, [batches, d.batch_id]);
  const invalid = list.filter((q) => !valid(q)).length;
  return (
    <fieldset disabled={busy}>
      <div className="panel">
        <h2>{e ? 'Edit draft' : 'Offline OMR exam'}</h2>
        <div className="fields">
          {[
            ['title', 'Exam name'],
            ['subject', 'Subject'],
            ['date', 'Date', 'date'],
            ['duration_min', 'Minutes', 'number'],
            ['marks', 'Marks per question', 'number'],
            ['negative', 'Negative marks', 'number'],
          ].map(([k, label, kind]) => (
            <label key={k}>
              {label}
              <input
                type={kind || 'text'}
                min={0}
                step={kind === 'number' ? 0.001 : undefined}
                value={d[k]}
                onChange={(ev) => change(k, kind === 'number' ? +ev.target.value : ev.target.value)}
              />
            </label>
          ))}
          <label>
            Batch
            <select value={d.batch_id} onChange={(ev) => change('batch_id', ev.target.value)}>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="bar paper-sets">
          <span>Paper sets</span>
          {abc.map((s) => (
            <label key={s}>
              <input
                type="checkbox"
                checked={d.sets.includes(s)}
                onChange={(ev) =>
                  change('sets', ev.target.checked ? [...d.sets, s].sort() : d.sets.filter((k) => k !== s))
                }
              />{' '}
              {s}
            </label>
          ))}
        </div>
        <details>
          <summary>Advanced marking</summary>
          <label>
            <input
              type="checkbox"
              checked={d.penalize}
              onChange={(ev) => change('penalize', ev.target.checked)}
            />{' '}
            Apply negative marks to invalid responses
          </label>
        </details>
      </div>
      <div className="panel">
        <h3>Questions</h3>
        <textarea
          aria-label="Paste questions"
          placeholder="Paste questions and an optional answer key"
          value={text}
          onChange={(ev) => type(ev.target.value)}
        />
        <div className="bar">
          <button disabled={!text.trim()} onClick={() => load()}>
            Extract text
          </button>
          <label className="file">
            Import PDF, DOCX or photo
            <input
              type="file"
              accept=".pdf,.docx,.jpg,.jpeg,.png"
              onChange={(ev) => {
                if (ev.target.files[0]) load(ev.target.files[0]);
                ev.target.value = '';
              }}
            />
          </label>
          <button
            onClick={() =>
              run(async () => show((await GET('/questions/' + institute.id)).filter((q) => q.type === 'mcq')))
            }
          >
            Question bank
          </button>
          <button onClick={() => add([{}])}>+ Add question</button>
        </div>
        {bank.length > 0 && (
          <select aria-label="Question bank" value="" onChange={(ev) => add([bank[+ev.target.value]])}>
            <option value="" disabled>
              Choose a bank question
            </option>
            {bank.map((q, i) => (
              <option key={q.id} value={i}>
                {q.subject} · {q.text}
              </option>
            ))}
          </select>
        )}
        {busy && <progress />}
        {list.map((q, i) => (
          <div key={i} className="line">
            <div className="bar">
              <strong>
                Q{i + 1} {!valid(q) && '· Needs review'}
              </strong>
              <button disabled={!i} onClick={() => move(i, i - 1)}>
                Up
              </button>
              <button disabled={i === list.length - 1} onClick={() => move(i, i + 1)}>
                Down
              </button>
              <button onClick={() => savePaper(list.filter((_, j) => j !== i))}>Remove</button>
            </div>
            <textarea
              aria-label="Statement"
              value={q.text}
              onChange={(ev) => update(i, { text: ev.target.value })}
            />
            <div className="fields">
              {q.options.map((opt, k) => (
                <label key={k}>
                  {abc[k]}
                  <input
                    value={opt}
                    onChange={(ev) =>
                      update(i, { options: q.options.map((x, j) => (j === k ? ev.target.value : x)) })
                    }
                  />
                </label>
              ))}
              <label>
                Correct answer
                <select
                  value={q.correct_index ?? ''}
                  onChange={(ev) =>
                    update(i, { correct_index: ev.target.value === '' ? null : +ev.target.value })
                  }
                >
                  <option value="">Choose</option>
                  {abc.map((s, j) => (
                    <option key={s} value={j}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              {['topic', 'explanation'].map((k) => (
                <label key={k}>
                  {k}
                  <input value={q[k]} onChange={(ev) => update(i, { [k]: ev.target.value })} />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="actions">
        {list.length} questions · {+(list.length * d.marks).toFixed(3)} marks · {invalid} incomplete
        <button
          className="primary"
          disabled={
            !list.length ||
            !d.batch_id ||
            !d.title.trim() ||
            !d.subject.trim() ||
            !d.date ||
            !d.sets.length ||
            d.marks <= 0 ||
            d.duration_min < 1
          }
          onClick={() =>
            run(async () => done((await POST('/tests/omr' + (e ? '/' + e.id + '/save' : ''), d)).id))
          }
        >
          Save draft
        </button>
      </div>
    </fieldset>
  );
}
export { valid };
