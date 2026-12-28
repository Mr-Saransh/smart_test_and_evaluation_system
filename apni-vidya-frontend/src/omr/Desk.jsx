import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { GET, POST, toast } from '../utils/api';
import Editor, { valid } from './Editor';
import Scanner from './Scanner';
import { queue } from './queue';
import { download, papers, sheets } from './pdf';
import { Results, Trends } from './Results';
import './omr.css';
const base = '/tests/omr';
function Printing({ e, rows, tab }) {
  const [set, choose] = useState(''),
    [ids, select] = useState([]),
    [busy, wait] = useState(false);
  async function file(fn, label) {
    wait(true);
    try {
      download(await fn(), label + '-' + e.id + '-' + (set || 'all') + '.pdf');
    } catch (err) {
      toast(err.message);
    } finally {
      wait(false);
    }
  }
  const sets = set ? [set] : e.sets;
  return (
    <fieldset className="panel" disabled={busy}>
      <h2>{tab}</h2>
      <label>
        Paper set
        <select value={set} onChange={(ev) => choose(ev.target.value)}>
          <option value="">{tab === 'OMR sheets' ? 'Leave unmarked' : 'All sets'}</option>
          {e.sets.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {tab === 'Question papers' ? (
        <div className="bar">
          <button className="primary" onClick={() => file(() => papers(e, sets, false), 'paper')}>
            Download papers
          </button>
          <button onClick={() => file(() => papers(e, sets, true), 'key-v' + e.version)}>
            Teacher key v{e.version}
          </button>
        </div>
      ) : (
        <>
          <p>Print A4 at actual size, one side only. Complete every ID column and mark one set per page.</p>
          <button onClick={() => file(() => sheets(e), 'blank')}>Generic sheet</button>
          <h3>Personalized sheets</h3>
          <label>
            <input
              type="checkbox"
              checked={ids.length === rows.length}
              onChange={(ev) => select(ev.target.checked ? rows.map((r) => r.public_id) : [])}
            />{' '}
            Entire batch
          </label>
          <div className="grid names">
            {rows.map((r) => (
              <label key={r.public_id}>
                <input
                  type="checkbox"
                  checked={ids.includes(r.public_id)}
                  onChange={(ev) =>
                    select(ev.target.checked ? [...ids, r.public_id] : ids.filter((x) => x !== r.public_id))
                  }
                />{' '}
                {r.full_name} · {r.public_id}
              </label>
            ))}
          </div>
          <button
            disabled={!ids.length}
            className="primary"
            onClick={() =>
              file(
                () =>
                  sheets(
                    e,
                    rows.filter((r) => ids.includes(r.public_id)),
                    set,
                  ),
                'personalized',
              )
            }
          >
            Download {ids.length} personalized
          </button>
        </>
      )}
      {busy && <progress />}
    </fieldset>
  );
}
function Key({ e, act }) {
  const [key, change] = useState(e.key),
    [reason, why] = useState(''),
    [preview, see] = useState(null);
  return (
    <div className="panel">
      <h2>Answer key v{e.version}</h2>
      <p>Edit the original options. Printed positions stay fixed in all sets.</p>
      {e.paper.map((q, i) => (
        <label key={i} className="line">
          {i + 1}. {q.text}
          <select
            value={key[i]}
            onChange={(ev) => {
              change(key.slice(0, i) + ev.target.value + key.slice(i + 1));
              see(null);
            }}
          >
            {q.options.map((v, j) => (
              <option key={j} value={'ABCD'[j]}>
                {'ABCD'[j]} · {v}
              </option>
            ))}
          </select>
        </label>
      ))}
      <label>
        Reason for correction
        <input value={reason} maxLength={350} onChange={(ev) => why(ev.target.value)} />
      </label>
      {preview && (
        <div>
          <h3>{preview.length} score changes</h3>
          {preview.map((r) => (
            <p key={r.id}>
              {r.student} · {r.id} · {r.before} → {r.after}
            </p>
          ))}
        </div>
      )}
      <div className="actions">
        <button
          disabled={key === e.key || !reason.trim()}
          onClick={async () => {
            if (preview) await act('key', { key, reason, confirm: true });
            else
              try {
                see((await POST(base + '/' + e.id + '/key', { key, revision: e.revision })).changes);
              } catch {}
          }}
        >
          {preview ? 'Confirm re-evaluation' : 'Preview changes'}
        </button>
      </div>
    </div>
  );
}
function History({ e }) {
  const [{ scans: records, keys }, set] = useState({ scans: [], keys: [] });
  useEffect(() => {
    GET(base + '/' + e.id + '/history')
      .then(set)
      .catch((err) => toast(err.message));
  }, [e.id]);
  return (
    <div className="panel">
      <h2>Answer key history</h2>
      {keys.map((k) => (
        <details key={k.version}>
          <summary>
            v{k.version} · {k.full_name} · {new Date(k.created_at).toLocaleString()}
          </summary>
          <p>
            {k.reason} · {k.answers}
          </p>
        </details>
      ))}
      <h2>Scan history</h2>
      {records.map((r) => (
        <details key={r.request_id + r.version}>
          <summary>
            {r.actor_name} · {new Date(r.created_at).toLocaleString()} · Key v{r.version} · {r.score} marks ·{' '}
            {r.current ? 'Current' : 'Replaced'}
          </summary>
          <p>
            {r.reason || 'No corrections'} · {r.full_name} · {r.public_id}
          </p>
          {r.pages.map((p) => (
            <p key={p.code}>
              Detected {p.id} / {p.set} · {p.detected}
            </p>
          ))}
          <p>
            Final set {r.paper_set} · {r.responses}
          </p>
        </details>
      ))}
      {!records.length && <p>No saved sheets</p>}
    </div>
  );
}
export default function Desk({ batches }) {
  const [params, navigate] = useSearchParams();
  const id = params.get('omr');
  const go = (value = '') => navigate(value ? { omr: value } : {});
  const [list, setList] = useState(null),
    [data, set] = useState(null),
    [tab, change] = useState('Overview'),
    [err, error] = useState('');
  const [available, enable] = useState(false);
  const [pending, update] = useState([]),
    [inFlight, block] = useState(false),
    [busy, wait] = useState(false);
  const { user, institute } = useAuth(),
    local = useRef(),
    syncing = useRef(false);
  const path = base + '/' + id;
  const [device] = useState(() => {
    const key = 'av-scanner/' + user.id;
    if (!localStorage.getItem(key)) localStorage.setItem(key, crypto.randomUUID());
    return localStorage.getItem(key);
  });
  async function switchTab(t) {
    if (t === tab || busy || inFlight) return;
    if (t === 'Scan & evaluate' || tab === 'Scan & evaluate') {
      wait(true);
      try {
        const open = t === 'Scan & evaluate';
        if (!local.current || (!open && (await local.current.list()).length))
          throw Error('Connect and sync all pending sheets first');
        await POST(path + '/session', { device, open, reason: 'Finished and synchronized' });
        await refresh();
      } catch (er) {
        toast(er.message);
        return;
      } finally {
        wait(false);
      }
    }
    change(t);
  }
  async function recover(session) {
    const reason = prompt(
      'Only recover a lost device after reconciling its physical sheets. Unsynced results may be lost. Enter the reason.',
    );
    if (!reason?.trim()) return;
    try {
      if (!local.current || (await local.current.list()).length) throw Error('Synchronize this device first');
      await POST(path + '/session', { ...session, reason, open: false });
      await refresh();
    } catch (er) {
      toast(er.message);
    }
  }
  const e = data?.exam,
    rows = data?.rows || [];
  const present = rows.filter((r) => r.request_id),
    missing = rows.filter((r) => !r.request_id);
  const absent = missing.filter((r) => r.absent);
  async function refresh() {
    const result = await GET(path);
    while (result.rows.length && result.rows.length % 200 === 0) {
      const next = await GET(path + '?offset=' + result.rows.length);
      result.rows.push(...next.rows);
      if (next.rows.length < 200) break;
    }
    set(result);
    return result;
  }
  async function sync() {
    if (syncing.current || !local.current) return;
    syncing.current = true;
    try {
      const items = await local.current.list();
      update(items);
      for (const item of items) {
        const result = await POST(path + '/scan', item);
        if (result.saved) await local.current.remove(item.request_id);
      }
      if (items.length) await refresh();
    } catch (err) {
      toast(err.message);
    } finally {
      update(await local.current.list());
      syncing.current = false;
    }
  }
  useEffect(() => {
    error('');
    if (id === 'all') {
      GET(base)
        .then(setList)
        .catch((er) => error(er.message));
      return;
    }
    if (['new', 'trends'].includes(id)) return;
    refresh()
      .then(async () => {
        local.current = await queue([user.id, institute.id, id, ''].join('/'));
        await sync();
        enable(true);
      })
      .catch((er) => error(er.message));
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  }, [id]);
  async function act(name, body = {}) {
    if (busy) return;
    wait(true);
    try {
      if (['review', 'publish'].includes(name) && (!local.current || (await local.current.list()).length))
        throw Error('Synchronize all pending results first');
      await POST(path + '/' + name, { ...body, revision: e.revision });
      await refresh();
      change(name === 'review' || name === 'publish' ? 'Results' : 'Overview');
    } catch (er) {
      toast(er.message);
    } finally {
      wait(false);
    }
  }
  async function save(payload) {
    if (!local.current) throw Error('Queue unavailable. Reconnect and reload before scanning.');
    await local.current.add(payload);
    let result;
    try {
      result = await POST(path + '/scan', payload);
    } catch (er) {
      if (er.status && er.status < 500 && er.status !== 429) {
        await local.current.remove(payload.request_id);
        throw er;
      }
      update(await local.current.list());
      return { saved: false };
    }
    if (!result.saved) throw Error('Server did not confirm the scan');
    await local.current.remove(payload.request_id);
    try {
      await refresh();
    } catch {
      toast('Saved. Reconnect to update the roster.');
    }
    return result;
  }
  const tabs = [
    'Overview',
    'Question papers',
    'OMR sheets',
    ...(e?.stage !== 'Published' ? ['Scan & evaluate'] : []),
    'Results',
    'Analytics',
    'Answer key',
    'History',
  ];
  return (
    <section className="omr">
      <div className="bar no-print">
        <button
          disabled={inFlight || tab === 'Scan & evaluate'}
          onClick={() => go(id === 'all' ? '' : 'all')}
        >
          ← {id === 'all' ? 'Online tests' : 'Examinations'}
        </button>
        {id === 'all' && (
          <>
            <button onClick={() => go('trends')}>Academic trends</button>
            <button className="primary" onClick={() => go('new')}>
              + Offline OMR exam
            </button>
          </>
        )}
      </div>
      {err && (
        <div role="alert">
          {err} <button onClick={() => location.reload()}>Reload</button>
        </div>
      )}
      {id === 'all' ? (
        <div className="panel">
          <h1>Offline examinations</h1>
          {list === null
            ? 'Loading exams…'
            : !list.length
              ? 'Create your first paper exam to start.'
              : list.map((t) => (
                  <div className="bar line" key={t.id}>
                    <div style={{ flex: '1 1 160px' }}>
                      <strong>{t.title}</strong>
                      <p>
                        {t.batch} · {t.subject} · {t.date}
                      </p>
                    </div>
                    <span>{t.stage}</span>
                    <button onClick={() => go(t.id)}>Open</button>
                  </div>
                ))}
        </div>
      ) : id === 'trends' ? (
        <Trends />
      ) : id === 'new' ? (
        <Editor batches={batches} done={go} />
      ) : !e ? (
        <progress />
      ) : (
        <>
          <div className="bar">
            <h1>{e.title}</h1>
            <strong>{e.stage}</strong>
          </div>
          <p>
            {e.subject} · {e.batch} · {e.date} · {e.duration_min} min · {e.paper.length} questions ·{' '}
            {e.total_marks} marks · Sets {e.sets.join(', ')}
          </p>
          {pending.length > 0 && (
            <div role="alert">
              <strong>Pending sync · {pending.length}</strong> <button onClick={sync}>Retry sync</button>
              {pending.map((d) => (
                <details key={d.request_id}>
                  <summary>
                    {d.public_id} · {d.set}
                  </summary>
                  {d.responses}{' '}
                  <button
                    onClick={async () => {
                      if (confirm('Discard this unsynced result permanently?')) {
                        await local.current.remove(d.request_id);
                        update(await local.current.list());
                      }
                    }}
                  >
                    Discard pending result
                  </button>
                </details>
              ))}
            </div>
          )}
          {e.stage === 'Draft' ? (
            <>
              <div className="bar">
                <button onClick={() => change('Edit')}>Edit draft</button>
                <button
                  className="primary"
                  disabled={busy || !e.paper.every(valid)}
                  onClick={() =>
                    confirm('Freeze this paper and the eligible roster for printing?') && act('finalize')
                  }
                >
                  Finalize for printing
                </button>
              </div>
              {tab === 'Edit' ? (
                <Editor
                  exam={e}
                  batches={batches}
                  done={async () => {
                    await refresh();
                    change('Overview');
                  }}
                />
              ) : (
                <div className="panel">
                  {e.paper.map((q, i) => (
                    <p key={i}>
                      {i + 1}. {q.text} · {valid(q) ? 'ABCD'[q.correct_index] : 'Needs review'}
                    </p>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <nav className="bar no-print">
                {tabs.map((t) => (
                  <button
                    key={t}
                    disabled={busy || (inFlight && t !== tab) || (t === 'Scan & evaluate' && !available)}
                    aria-pressed={tab === t}
                    onClick={() => switchTab(t)}
                  >
                    {t}
                  </button>
                ))}
              </nav>
              <p>
                {rows.length} eligible · {present.length} evaluated · {missing.length - absent.length}{' '}
                remaining · {absent.length} AB · {inFlight ? 1 : 0} in review · Key v{e.version}
              </p>
              {tab !== 'Scan & evaluate' &&
                e.sessions?.map((session) => (
                  <div role="alert" key={session.device + session.actor}>
                    Open scanner · {session.full_name} · {new Date(session.opened_at).toLocaleString()}
                    {session.actor === user.id && session.device === device ? (
                      <button onClick={() => switchTab('Scan & evaluate')}>Resume & finish</button>
                    ) : (
                      user.role === 'institute_admin' && (
                        <button onClick={() => recover(session)}>Recover lost device</button>
                      )
                    )}
                  </div>
                ))}
              {tab === 'Overview' && (
                <div className="panel">
                  <h2>Exam progress</h2>
                  <progress value={present.length + absent.length} max={rows.length} />
                  <p>
                    Print the selected papers and answer sheets. Check every sheet before confirming absences
                    and publishing results.
                  </p>
                  <button
                    className="primary"
                    disabled={!available && e.stage !== 'Published'}
                    onClick={() => switchTab(e.stage === 'Published' ? 'Results' : 'Scan & evaluate')}
                  >
                    {e.stage === 'Published' ? 'View results' : 'Check sheets'}
                  </button>
                </div>
              )}
              {['Question papers', 'OMR sheets'].includes(tab) && (
                <Printing key={tab} {...{ e, rows, tab }} />
              )}
              {tab === 'Scan & evaluate' && (
                <>
                  <Scanner {...{ e, rows, pending, save }} onBusy={block} />
                  <button disabled={inFlight || !!pending.length} onClick={() => switchTab('Results')}>
                    Finish scanning
                  </button>
                </>
              )}
              {tab === 'Answer key' && <Key key={e.version} {...{ e, act }} />}
              {tab === 'History' && <History e={e} />}
              {['Results', 'Analytics'].includes(tab) && <Results key={tab} {...{ e, rows, tab }} />}
              {tab === 'Results' && e.stage !== 'Published' && (
                <div className="actions">
                  <button onClick={() => switchTab('Scan & evaluate')}>Continue scanning</button>
                  <button
                    className="primary"
                    disabled={busy || pending.length > 0 || !!e.sessions?.length}
                    onClick={() =>
                      e.stage === 'Review'
                        ? confirm('Publish these results to students and parents?') && act('publish')
                        : confirm('Confirm ' + missing.length + ' unscanned students as absent?') &&
                          act('review', { absent: missing.map((r) => r.student_id) })
                    }
                  >
                    {e.stage === 'Review' ? 'Publish results' : 'Confirm absences & review'}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
