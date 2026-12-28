import { useEffect, useState } from 'react';
import { ChartNoAxesCombined, Crosshair, Gauge, ListChecks, TrendingUp } from 'lucide-react';
import { GET } from '../../utils/api';
import './StudentAnalytics.css';

const pct = n => n == null ? '—' : n + '%';
const label = { strength: 'Strength', weakness: 'Weakness', mixed: 'Mixed', insufficient: 'Limited data' };

export function LatestAnalytics({ result, studentId }) {
  const [data, setData] = useState(null);
  const query = new URLSearchParams({ student_id: studentId });
  if (result.attempt_number) query.set('attempt', result.attempt_number);
  query.set('summary', '1');
  const url = '/tests/' + result.test_id + '/result-detail?' + query;
  useEffect(() => {
    let active = true;
    GET(url).then(r => { if (active) setData({ url, analytics: r.analytics }); })
      .catch(() => { if (active) setData({ url, error: true }); });
    return () => { active = false; };
  }, [url]);
  if (data?.url !== url) return <p>Loading the latest report…</p>;
  if (data.error) return <p>Latest analytics unavailable. Open an exam below to review its results.</p>;
  return <StudentAnalytics data={data.analytics} title={result.title || result.test_title} />;
}

export function StudentAnalytics({ data, title }) {
  if (!data) return null;
  const { attempted, correct, total, series, change, topics, format, guidance, peerCount, peerMean, peersBelow } = data;
  const strengths = topics.filter(t => t.label === 'strength');
  const weaknesses = topics.filter(t => t.label === 'weakness');
  const scores = series.map(t => t.score);
  const floor = Math.min(0,...scores);
  const range = Math.max(100,...scores) - floor;
  return <section className="student-analytics" aria-label="Student analytics">
    <div className="sa-heading"><ChartNoAxesCombined size={23} />
      <h2>{title ? 'Latest exam · ' + title : 'Performance Analytics'}</h2>
      <b>{format}</b>
    </div>
    <div className="sa-metrics">
      {[
        [Crosshair, 'Accuracy', pct(data.accuracy), attempted ? correct + ' of ' + attempted + ' attempts correct' : 'No objective answers'],
        [ListChecks, 'Coverage', pct(data.coverage), attempted + ' of ' + total + ' objective questions attempted'],
        [Gauge, 'Speed', data.speed == null ? '—' : (data.approximate ? '≈ ' : '') + (data.speed === 0 ? '<0.1' : data.speed) + ' s',
          data.speed != null ? 'Average per question' : format === 'OMR' ? 'No individual OMR timer' : 'No recorded time'],
        [TrendingUp, 'Readiness', data.readiness == null ? '—' : data.readiness + '/100',
          series.length > 1 ? 'Weighted over ' + series.length + ' tests' : 'Needs two scored tests'],
      ].map(([Icon,name,value,hint]) => <div key={name}>
        <span><Icon size={16}/>{name}</span><strong>{value}</strong><small>{hint}</small>
      </div>)}
    </div>
    <div className="sa-pair">
      <div>
        <h3>Progress</h3>
        {change == null ? <p>Another scored test in the same subject and batch is needed to show a change.</p> :
          <p><b>{change > 0 ? '+' : ''}{change} percentage points</b> since the previous test.</p>}
        {series.map(({ title: name, score }, i) => <div key={i} className="sa-score">
          <span>{name}</span>
          <div><i style={{ left: (Math.min(0,score)-floor)*100/range+'%', width: Math.abs(score)*100/range+'%' }} /></div>
          <b>{pct(score)}</b>
        </div>)}
      </div>
      <div>
        <h3>Rankings &amp; Comparison</h3>
        <p>Exam rank <b>{data.rank == null ? '—' : '#' + data.rank}</b></p>
        {peerCount ? <>
          <p>Average of {peerCount} other {peerCount === 1 ? 'student' : 'students'} on this exam <b>{pct(peerMean)}</b></p>
          {peersBelow != null && <p><b>{pct(peersBelow)}</b> of those students scored below this result.</p>}
        </> : <p>No other scored students on this test yet.</p>}
      </div>
    </div>
    {topics.length > 0 && <>
      <div className="sa-pair">
        <div><h3>Strengths</h3><p>{strengths.map(t => t.name).join(', ') || 'No clear strengths on this test yet.'}</p></div>
        <div><h3>Weaknesses</h3><p>{weaknesses.map(t => t.name).join(', ') || 'No clear weaknesses on this test yet.'}</p></div>
      </div>
      <div className="sa-guide">
        <h3>Guidance</h3>
        <ul>{guidance.map((text,i) => <li key={i}>{text}</li>)}</ul>
      </div>
      <details open={topics.length <= 6}>
        <summary>Topic accuracy · {topics.length}</summary>
        {topics.map(t => <div className="sa-topic" key={t.name}>
          <b>{t.name}</b>
          <span>{t.correct}/{t.attempted} correct · {t.total - t.attempted} skipped</span>
          <b>{pct(t.accuracy)}</b>
          <span>{t.low == null ? 'No attempts' : t.low + '–' + t.high + '% interval'}</span>
          <b data-label={t.label}>{label[t.label]}</b>
        </div>)}
      </details>
    </>}
    <details>
      <summary>How these metrics are calculated</summary>
      <p>Accuracy divides correct answers by attempted objective questions. Invalid OMR marks count as attempts. Blank answers reduce coverage and are excluded from accuracy. Written responses are excluded from accuracy.</p>
      <p>Speed divides recorded CBT duration by all questions, including skips. The ≈ symbol marks estimates from whole minutes.</p>
      <p>Progress includes mock tests and other graded exams. It uses this result and the latest attempt on up to four earlier published tests in this batch and subject, ordered by submission time. Readiness averages these scores after limiting each to 0–100%. The oldest score has weight 1, the next has weight 2 and so on. Test difficulty can vary. This index does not predict an exam outcome.</p>
      <p>Comparison uses each other student’s latest score on this exam. Ties do not count as lower scores. {format === 'CBT' ? 'Official CBT ranks include repeat attempts and use recorded minutes to break score ties.' : 'Equal OMR scores share a rank.'}</p>
      <p>Topic labels use a 95% Wilson interval for correct answers among attempts. A range entirely above 50% indicates a strength and one entirely below 50% indicates a weakness. Other results are mixed or have fewer than four attempts. Guidance prioritises the most missed questions.</p>
    </details>
  </section>;
}
