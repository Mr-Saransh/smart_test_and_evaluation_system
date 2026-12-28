import { StudentAnalytics } from '../../components/dashboard/StudentAnalytics';
import {Report} from '../../omr/Results'
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { GET, toast } from '../../utils/api';
import { DownloadIcon } from '../../components/common/Icons';
import { formatDate } from '../../utils/helpers';
import { SkeletonCard, SkeletonTable } from '../../components/common/Skeleton';
import { useAuth } from '../../context/AuthContext';

export function DetailedReport() {
  const { test_id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // 'all' | 'correct' | 'wrong' | 'skipped'

  const handleBack = useCallback(() => {
    // If opened in a new tab / window with no history
    if (window.history.length <= 1) {
      if (user?.role === 'student') navigate('/student/tests');
      else if (user?.role === 'teacher') navigate('/teacher/tests');
      else if (user?.role === 'parent') navigate('/parent');
      else navigate('/admin/tests');
      return;
    }

    // If navigated from attempt page, redirect to tests list to avoid bounce
    if (document.referrer && document.referrer.includes('/attempt')) {
      if (user?.role === 'student') navigate('/student/tests');
      else navigate('/admin/tests');
      return;
    }

    // Standard history back with role fallback
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
    } else {
      if (user?.role === 'student') navigate('/student/tests');
      else if (user?.role === 'teacher') navigate('/teacher/tests');
      else if (user?.role === 'parent') navigate('/parent');
      else navigate('/admin/tests');
    }
  }, [navigate, user?.role]);

  useEffect(() => {
    const params = new URLSearchParams();
    for (const key of ['student_id','attempt']) {
      if (searchParams.has(key)) params.set(key, searchParams.get(key));
    }
    let active = true;
    setLoading(true);
    setReport(null);
    setFilter('all');
    GET(`/tests/${test_id}/result-detail?${params}`)
      .then(data => {
        if (active) setReport(data.omr ? data : {
          ...data, questions: data.questions.map((q, index) => ({ ...q, number: index + 1 })),
        });
      })
      .catch(err => {
        if (!active) return;
        toast(err.message || 'Failed to load detailed assessment report');
        handleBack();
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [test_id, searchParams, handleBack]);

  const filteredQuestions = useMemo(() => {
    if (!report?.questions) return [];
    if (filter === 'correct') return report.questions.filter(q => q.status === 'correct');
    if (filter === 'wrong') return report.questions.filter(q => q.status === 'wrong');
    if (filter === 'skipped') return report.questions.filter(q => q.status === 'skipped');
    return report.questions;
  }, [report, filter]);

  if (loading) {
    return (
      <div style={{ padding: 40, maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <SkeletonCard height={120} />
        <div className="g4">
          <SkeletonCard height={80} />
          <SkeletonCard height={80} />
          <SkeletonCard height={80} />
          <SkeletonCard height={80} />
        </div>
        <SkeletonTable rows={5} />
      </div>
    );
  }

  if (!report) return null;
  if(report.omr)return <Report r={report} back={handleBack}/>;

  const { test, submission, stats, analytics, questions } = report;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="animate-fade-in assessment-report-page" style={{ padding: '24px 20px 60px 20px', maxWidth: 1000, margin: '0 auto' }}>
      
      {/* Top Action Bar */}
      <div className="fxb no-print" style={{ marginBottom: 20, flexWrap: 'wrap', gap: 8 }}>
        <button className="btn bs" onClick={handleBack} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          ← {user?.role === 'student' ? 'Back to Assessments' : 'Back to Tests'}
        </button>
        <button className="btn bs" onClick={handlePrint} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <DownloadIcon size={16} /> Print Report
        </button>
      </div>

      {/* Hero Scorecard Banner */}
      <div className="card" style={{ background: 'var(--gradient-brand)', color: '#fff', padding: 28, marginBottom: 24, borderRadius: 'var(--radius-xl)' }}>
        <div className="fxb" style={{ flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.9, fontWeight: 700, marginBottom: 4 }}>
              Learning Evaluation Report &bull; {test.subject}
            </div>
            <h1 className="h1" style={{ color: '#fff', marginBottom: 6, fontSize: '1.75rem' }}>{test.title}</h1>
            <div style={{ fontSize: 14, opacity: 0.9 }}>
              Student: <strong>{submission.student_name}</strong> &bull; Attempt #{submission.attempt_number} &bull; Submitted: {formatDate(submission.submitted_at)}
            </div>
          </div>

          {/* Large Score Pill */}
          <div style={{ background: 'rgba(255, 255, 255, 0.18)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.3)', padding: '16px 28px', borderRadius: 16, textAlign: 'center' }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', opacity: 0.85 }}>TOTAL SCORE</div>
            <div style={{ fontSize: '2.5rem', fontWeight: 900, lineHeight: 1.1 }}>
              {submission.score} <span style={{ fontSize: '1.25rem', opacity: 0.75 }}>/ {submission.max_marks}</span>
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4 }}>
              {submission.percentage == null ? "—" : submission.percentage + "%"} &bull; Rank #{submission.rank || '-'}
            </div>
          </div>
        </div>
      </div>

      <StudentAnalytics data={analytics} />

      {report.subject_breakdown?.length > 1 && <div className="card" style={{marginBottom: 20}}>
        <h2 className="h2">Subject accuracy</h2>
        {report.subject_breakdown.map(row => <p key={row.subject}>
          <strong>{row.subject}</strong> · {row.correct} correct · {row.wrong} incorrect · {row.skipped} skipped · {row.accuracy == null ? 'No attempts' : row.accuracy + '% accuracy'}
        </p>)}
      </div>}

      {/* Question-by-Question Detailed Review */}
      <div>
        <div className="fxb" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
          <h2 className="h2" style={{ marginBottom: 0 }}>Question-wise Detailed Review</h2>
          
          {/* Question Filter Badges */}
          <div className="fx" style={{ gap: 6, flexWrap: "wrap" }}>
            {[
              { id: 'all', label: `All (${questions.length})` },
              { id: 'correct', label: `Correct (${stats.correct})` },
              { id: 'wrong', label: `Wrong (${stats.wrong})` },
              { id: 'skipped', label: `Skipped (${stats.skipped})` }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                className={`btn bsm ${filter === tab.id ? 'bp' : 'bs'}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Question Cards List */}
        <div className="fx" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 16 }}>
          {filteredQuestions.map((q) => {
            const isCorrect = q.status === 'correct';
            const isWrong = q.status === 'wrong';
            const written = q.status === 'written';

            const borderCol = isCorrect ? 'var(--color-success)' : isWrong ? 'var(--color-error)' : 'var(--border-light)';
            const statusBg = isCorrect ? '#d1fae5' : isWrong ? '#fee2e2' : 'var(--bg-subtle)';
            const statusFg = isCorrect ? '#059669' : isWrong ? '#dc2626' : 'var(--text-secondary)';

            return (
              <div
                key={q.id}
                className="card"
                style={{
                  padding: 20,
                  borderLeft: `5px solid ${borderCol}`,
                  background: 'var(--bg-surface)'
                }}
              >
                {/* Question Card Header */}
                <div className="fxb" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
                  <div className="fx" style={{ gap: 10, alignItems: 'center' }}>
                    <span style={{ fontWeight: 800, fontSize: 14 }}>Question {q.number}</span>
                    <span className="badge" style={{ background: statusBg, color: statusFg, fontWeight: 700 }}>
                      {isCorrect ? '✓ Correct' : isWrong ? '✗ Incorrect' : written ? 'Written' : '— Skipped'}
                    </span>
                  </div>
                  <span className="badge" style={{ background: 'var(--bg-subtle)', fontWeight: 700 }}>
                    {isCorrect ? `+${q.marks_earned} Marks` : isWrong ? `${q.marks_earned} Marks` : written ? (q.marks_earned == null ? 'Awaiting grade' : q.marks_earned + ' Marks') : '0 Marks'}
                  </span>
                </div>

                {/* Question Statement */}
                <p style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.5, marginBottom: 16, color: 'var(--text-primary)' }}>
                  {q.text}
                </p>

                {/* Options Review Grid */}
                {written && <p>Response · {String(q.student_answer ?? 'No answer')}</p>}
                {!written && Array.isArray(q.options) && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(240px,100%),1fr))', gap: 10, marginBottom: 14 }}>
                    {q.options.map((opt, oIdx) => {
                      const isStudentChoice = q.student_answer === oIdx;
                      const isCorrectChoice = q.correct_index === oIdx;

                      let optBg = 'var(--bg-subtle)';
                      let optBorder = '1px solid var(--border-light)';
                      let badge = null;

                      if (isCorrectChoice) {
                        optBg = '#ecfdf5';
                        optBorder = '2px solid #10b981';
                        badge = <span style={{ color: '#059669', fontWeight: 700, fontSize: 12, marginLeft: 'auto' }}>✓ Correct Answer</span>;
                      } else if (isStudentChoice && !isCorrectChoice) {
                        optBg = '#fef2f2';
                        optBorder = '2px solid #ef4444';
                        badge = <span style={{ color: '#dc2626', fontWeight: 700, fontSize: 12, marginLeft: 'auto' }}>✗ Your Choice</span>;
                      }

                      return (
                        <div
                          key={oIdx}
                          style={{
                            padding: '10px 14px',
                            borderRadius: 8,
                            background: optBg,
                            border: optBorder,
                            display: 'flex', flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: 8,
                            fontSize: 13
                          }}
                        >
                          <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{String.fromCharCode(65 + oIdx)}.</span>
                          <span style={{ color: 'var(--text-primary)', fontWeight: isCorrectChoice || isStudentChoice ? 600 : 400 }}>
                            {opt}
                          </span>
                          {badge}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Explanation / Notes */}
                {q.explanation && (
                  <div style={{ background: 'var(--bg-subtle)', padding: '10px 14px', borderRadius: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                    <strong>Explanation:</strong> {q.explanation}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}
