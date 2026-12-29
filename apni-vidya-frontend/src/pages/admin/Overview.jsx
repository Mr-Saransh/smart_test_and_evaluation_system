import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GET } from '../../utils/api';

export function Overview() {
  const { user, institute } = useAuth();
  const teacher = user.role === 'teacher';
  const base = teacher ? '/teacher' : '/admin',
    tests = base + '/tests';
  const [data, set] = useState(null);
  const [error, fail] = useState('');
  const instituteId = institute?.id;
  useEffect(() => {
    if (!instituteId) return;
    let current = true;
    set(null);
    fail('');
    GET('/dashboard' + base + '/' + instituteId)
      .then((d) => {
        if (current) set(d);
      })
      .catch((e) => {
        if (current) fail(e.message);
      });
    return () => {
      current = false;
    };
  }, [instituteId, base]);
  if (!institute)
    return (
      <section className="card">
        <h1 className="h1">Welcome to Apni Vidya</h1>
        {teacher ? (
          'Ask the administrator to check your institute assignment.'
        ) : (
          <Link className="btn bp" to="/admin/institute">
            Set up your institute
          </Link>
        )}
      </section>
    );
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <progress aria-label="Loading exam activity" />;
  const { exams, batches } = data;
  const papers = exams.filter((e) => e.stage);
  const pending = papers.filter((e) => ['Ready', 'Scanning'].includes(e.stage));
  const reviews = papers.filter((e) => e.stage === 'Review');
  const drafts = papers.filter((e) => e.stage === 'Draft');
  const upcoming = exams
    .filter((e) => ['Open', 'Scheduled', 'Ready'].includes(e.state))
    .sort((a, b) => new Date(a.exam_date || a.start_date || 0) - new Date(b.exam_date || b.start_date || 0));
  const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
  const cards = teacher
    ? [
        ['Open or scheduled', upcoming.length, tests],
        ['Sheets outstanding', sum(pending, 'eligible') - sum(pending, 'scanned'), tests + '?omr=all'],
        ['Awaiting publication', reviews.length, tests + '?omr=all'],
        ['Paper drafts', drafts.length, tests + '?omr=all'],
      ]
    : [
        ['Enrolled in active batches', sum(batches, 'students'), base + '/students'],
        ['Active batches', batches.length, base + '/batches'],
        ['Online and paper exams', exams.length, tests],
        ['Published submissions', sum(batches, 'submissions'), tests + '?omr=trends'],
      ];
  const list = (title, rows, empty) => (
    <section className="card">
      <h2>{title}</h2>
      {rows.length ? (
        rows.slice(0, 5).map((e) => (
          <Link
            className="exam-row"
            key={e.id}
            to={tests + (e.stage ? '?omr=' + e.id : '?batch=' + e.batch_id)}
          >
            <div>
              <strong>{e.title}</strong>
              <small>
                {e.batch} · {e.stage ? 'OMR' : 'Online'} ·{' '}
                {e.exam_date || (e.start_date ? new Date(e.start_date).toLocaleString() : 'No start date')}
              </small>
            </div>
            <div>
              <b>{e.state}</b>
              <small>
                {e.stage && e.stage !== 'Published'
                  ? e.stage === 'Draft'
                    ? 'Edit paper'
                    : e.scanned + ' / ' + e.eligible + ' scanned'
                  : e.participants + ' took part'}
                {e.absent ? ' · ' + e.absent + ' absent' : ''}
              </small>
            </div>
          </Link>
        ))
      ) : (
        <p className="muted">{empty}</p>
      )}
      {rows.length > 5 && <Link to={tests}>View all exams</Link>}
    </section>
  );
  return (
    <main className="exam-home">
      {user.online_enabled === false && (
        <p className="card" role="status">Exam tools are temporarily unavailable. You can still manage your account and institute profile.</p>
      )}
      <header>
        <div>
          <small>{institute.name}</small>
          <h1 className="h1">{teacher ? 'My examinations' : 'Examination overview'}</h1>
        </div>
        {user.online_enabled !== false && <div className="exam-actions">
          <Link className="btn bs" to={tests + '?new=online'}>
            + Online test
          </Link>
          <Link className="btn bp" to={tests + '?omr=new'}>
            + Offline OMR exam
          </Link>
        </div>}
      </header>
      <section className="exam-metrics">
        {cards.map(([label, value, to]) => (
          <Link to={to} key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </Link>
        ))}
      </section>
      {!batches.length && (
        <section className="card">
          {teacher ? (
            'Ask your administrator to assign a batch.'
          ) : (
            <Link to="/admin/batches">Create a batch and assign its teacher to get started</Link>
          )}
        </section>
      )}
      <div className="exam-columns">
        {list('Open and upcoming', upcoming, 'No exams scheduled.')}
        {teacher
          ? list('OMR work queue', [...reviews, ...pending, ...drafts], 'All paper exams are up to date.')
          : list(
              'Recent participation',
              exams.filter((e) => ['Published', 'Open', 'Closed'].includes(e.state)),
              'Participation appears as students submit or results are published.',
            )}
      </div>
      <section className="card">
        <header>
          <h2>Batch performance</h2>
          <Link to={tests + '?omr=trends'}>Compare results →</Link>
        </header>
        {batches.map((b) => (
          <Link className="exam-row" key={b.id} to={tests + '?batch=' + b.id}>
            <div>
              <strong>{b.name}</strong>
              <small>
                {b.students} students · {b.submissions} published submissions
              </small>
            </div>
            <b>{b.average == null ? 'No scores' : b.average + '% average'}</b>
          </Link>
        ))}
        {!batches.length && <p className="muted">No active batches assigned.</p>}
      </section>
    </main>
  );
}
