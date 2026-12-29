import { LatestAnalytics } from '../../components/dashboard/StudentAnalytics';
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { GET, POST } from '../../utils/api';
import { useLocation, useNavigate } from 'react-router-dom';
import {FileTextIcon, MegaphoneIcon} from '../../components/common/Icons';
import { EmptyState } from '../../components/common/EmptyState';
import { LeaderboardView } from '../../components/common/LeaderboardView';
import { formatDate, getScoreColor } from '../../utils/helpers';
import { Link } from 'react-router-dom';
import { Published } from '../../omr/Results';

function Progress({ report, parent, compact, ranking }) {
  const { student, performance, swot, upcoming } = report;
  const rows = performance.recent_tests;
  const topics = (title, items) => (
    <section className="card">
      <h2>{title}</h2>
      {items.length ? (
        items.map((t) => (
          <div key={t.topic} className="exam-row">
            <span>{t.topic}</span>
            <b>{t.accuracy}%</b>
          </div>
        ))
      ) : (
        <p className="muted">No clear pattern yet. Topics appear when the accuracy interval falls entirely above or below 50%.</p>
      )}
    </section>
  );
  return (
    <article className="exam-home">
      <header>
        <div>
          <small>{student.batch || 'No batch assigned'}</small>
          <h2>{student.name}</h2>
        </div>
        {compact && <Link to={parent ? '/parent/progress' : '/student/progress'}>View progress →</Link>}
      </header>
      {!ranking && (
        <div className="exam-metrics">
          <div>
            <small>Submissions</small>
            <strong>{performance.tests_taken}</strong>
          </div>
          <div>
            <small>Average</small>
            <strong>{rows.length ? performance.average_pct + '%' : '—'}</strong>
          </div>
          <div>
            <small>Latest score</small>
            <strong>{rows.length ? rows[0].percentage + '%' : '—'}</strong>
          </div>
          <div>
            <small>Latest rank</small>
            <strong>{rows[0]?.rank || '—'}</strong>
          </div>
        </div>
      )}
      {!compact && !ranking && rows.length > 0 && <LatestAnalytics result={rows[0]} studentId={student.id} />}
      {!!upcoming?.length && !ranking && (
        <section className="card">
          <h2>Upcoming paper exams</h2>
          {upcoming.map((e, i) => (
            <div className="exam-row" key={i}>
              {e.title} · {e.subject}
              <strong>{e.exam_date}</strong>
            </div>
          ))}
        </section>
      )}
      <section className="card">
        <h2>{ranking ? 'Exam rankings' : compact ? 'Recent results' : 'Performance history'}</h2>
        {rows.length ? (
          <>
            {rows.slice(0, compact ? 3 : 10).map((r, i) => (
              <Link className="exam-row" key={i} to={'/report/' + r.test_id + '?student_id=' + student.id + '&attempt=' + r.attempt_number}>
                <div>
                  <strong>{r.title}</strong>
                  <small>
                    {formatDate(r.submitted_at)} · {r.exam_type === 'omr' ? 'OMR' : 'CBT #' + r.attempt_number} · Review answers
                    and mistakes
                  </small>
                </div>
                <div>
                  <b>{r.percentage}%</b>
                  <small>
                    {r.score} / {r.max_marks} · Rank {r.rank || '—'}
                  </small>
                </div>
              </Link>
            ))}
            {!compact && (
              <small>
                Showing the latest {rows.length} submissions. Open an exam to see the detailed report.
              </small>
            )}
          </>
        ) : (
          <p className="muted">Results appear after the first graded exam.</p>
        )}
      </section>
      {!ranking && (
        <div className="exam-columns">
          {topics('Across tests · Needs revision', swot.weaknesses)}
          {topics('Across tests · Strengths', swot.strengths)}
        </div>
      )}
    </article>
  );
}
export function StudentPortal() {
  const { user, updateUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const parent = user.role === 'parent';
  const [error, fail] = useState('');
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone: '',
    date_of_birth: '',
    address: '',
    parent_name: '',
    parent_phone: '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState({ error: '', success: '' });

  const view = location.pathname.split('/')[2] || 'home';

  useEffect(() => {
    let current = true;
    setLoading(true);
    fail('');
    const home = ['home', 'progress'].includes(view);
    Promise.all([
      home || (parent && view === 'leaderboard')
        ? GET(parent ? '/dashboard/parent' : '/dashboard/student')
        : null,
      !parent && user.online_enabled !== false && ['home', 'tests'].includes(view) ? GET('/tests/student/mine') : [],
      view === 'announcements' ? GET('/announcements/feed') : [],
      view === 'profile' ? GET('/students/me') : null,
      !parent && view === 'leaderboard' ? GET('/leaderboard/mine') : null,
    ])
      .then(([portfolio, tests, announcements, profile, leaderboard]) => {
        if (!current) return;
        setData({ portfolio, tests, announcements, profile, leaderboard });
        if (profile) {
          setProfileForm({
            full_name: profile.full_name || user?.full_name || '',
            phone: profile.phone || (user?.phone?.startsWith('TMP') ? '' : user?.phone) || '',
            date_of_birth: profile.date_of_birth ? profile.date_of_birth.slice(0, 10) : '',
            address: profile.address || '',
            parent_name: profile.parent_name || '',
            parent_phone: profile.parent_phone || '',
          });
        }
      })
      .catch((e) => {
        if (current) fail(e.message);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [user, view, parent]);
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profileForm.full_name.trim()) {
      setProfileMsg({ error: 'Full name is required', success: '' });
      return;
    }
    if (!profileForm.phone.trim() || !/^(\+?91|0)?[6-9]\d{9}$/.test(profileForm.phone.trim())) {
      setProfileMsg({ error: 'Enter a valid 10-digit mobile number', success: '' });
      return;
    }

    setProfileSaving(true);
    setProfileMsg({ error: '', success: '' });

    try {
      await POST('/students/profile-setup', {
        full_name: profileForm.full_name.trim(),
        phone: profileForm.phone.trim(),
        address: profileForm.address.trim() || null,
        date_of_birth: profileForm.date_of_birth || null,
        parent_name: profileForm.parent_name.trim() || null,
        parent_phone: profileForm.parent_phone.trim() || null,
      });

      updateUser({
        full_name: profileForm.full_name.trim(),
        phone: profileForm.phone.trim(),
        profile_completed: true,
      });
      setData((prev) => ({
        ...prev,
        profile: {
          ...(prev.profile || {}),
          full_name: profileForm.full_name.trim(),
          phone: profileForm.phone.trim(),
          address: profileForm.address.trim(),
          date_of_birth: profileForm.date_of_birth,
          parent_name: profileForm.parent_name.trim(),
          parent_phone: profileForm.parent_phone.trim(),
        },
      }));
      setProfileMsg({ error: '', success: 'Profile updated successfully!' });
      setTimeout(() => setProfileMsg({ error: '', success: '' }), 4000);
    } catch (err) {
      setProfileMsg({ error: err.message || 'Failed to update profile', success: '' });
    } finally {
      setProfileSaving(false);
    }
  };

  const renderTests = () => {
    const tests = data.tests || [];
    return tests.length === 0 ? (
      <EmptyState
        icon={FileTextIcon}
        title="No Assessments Available"
        description="No active or scheduled assessments for your batch."
      />
    ) : (
      <div className="g3">
        {tests.map((t) => {
          const isUpcoming = t.window_status === 'upcoming';
          const isClosed = t.window_status === 'closed';
          const isSubmitted = Boolean(t.submitted);
          const canAttempt = t.can_attempt;

          let badgeBg = '#d1fae5';
          let badgeFg = '#059669';
          if (isUpcoming) {
            badgeBg = '#fef3c7';
            badgeFg = '#d97706';
          } else if (isClosed) {
            badgeBg = '#f1f5f9';
            badgeFg = '#64748b';
          } else if (isSubmitted) {
            badgeBg = '#dbeafe';
            badgeFg = '#2563eb';
          }

          return (
            <div key={t.id} className="card card-hover" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="fxb" style={{ marginBottom: 6 }}>
                <h3 className="h3" style={{ marginBottom: 0, fontSize: 16 }}>
                  {t.title}
                </h3>
                <span className="badge" style={{ background: badgeBg, color: badgeFg, fontWeight: 700 }}>
                  {t.status_label || (t.status || 'ACTIVE').toUpperCase()}
                </span>
              </div>
              <div className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
                {t.subject || 'General'}
              </div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 16, flex: 1 }}>
                <div className="fx" style={{ gap: 6, marginBottom: 4 }}>
                  🕒 {t.duration_min} mins &bull; 🎯 {t.total_marks} marks &bull; 📝 {t.question_count || 0}{' '}
                  Qs
                </div>
                {t.start_date && t.end_date && (
                  <div className="fx" style={{ gap: 6, fontSize: 11 }}>
                    📅 {formatDate(t.start_date)} – {formatDate(t.end_date)}
                  </div>
                )}
              </div>

              {canAttempt && (
                <button
                  className="btn bp w-full"
                  style={{ justifyContent: 'center' }}
                  onClick={() => navigate(`/play-test/${t.id}`)}
                >
                  Start Assessment (Attempt {t.attempts_used + 1}/{t.attempt_limit || 1})
                </button>
              )}

              {isUpcoming && (
                <button className="btn bs w-full" disabled style={{ justifyContent: 'center', opacity: 0.7 }}>
                  Opens {formatDate(t.start_date)}
                </button>
              )}

              {isSubmitted && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                  <div
                    className="fxb"
                    style={{ background: 'var(--bg-secondary)', padding: '10px 12px', borderRadius: 8 }}
                  >
                    <div style={{ fontSize: 13 }}>
                      Score:{' '}
                      <strong style={{ color: getScoreColor((t.score / (t.max_marks || 1)) * 100) }}>
                        {t.score}/{t.max_marks}
                      </strong>
                    </div>
                    {canAttempt && (
                      <button className="btn bd bsm" onClick={() => navigate(`/play-test/${t.id}`)}>
                        Retake
                      </button>
                    )}
                  </div>
                  <button
                    className="btn bs bsm w-full"
                    style={{ justifyContent: 'center' }}
                    onClick={() => navigate(`/report/${t.id}`)}
                  >
                    View Detailed Evaluation →
                  </button>
                </div>
              )}

              {isClosed && !isSubmitted && (
                <div
                  className="badge"
                  style={{
                    background: '#f1f5f9',
                    color: '#64748b',
                    textAlign: 'center',
                    padding: '8px 12px',
                  }}
                >
                  Assessment Window Closed
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderAnnouncements = () => {
    const anns = data.announcements || [];
    return anns.length === 0 ? (
      <EmptyState icon={MegaphoneIcon} title="No Announcements" />
    ) : (
      <div className="g2">
        {anns.map((a) => (
          <div
            key={a.id}
            className="card card-hover"
            style={{ borderLeft: '4px solid var(--color-primary)' }}
          >
            <div className="fxb" style={{ marginBottom: 12 }}>
              <h3 className="h3" style={{ marginBottom: 0 }}>
                {a.title}
              </h3>
              <div className="muted" style={{ fontSize: 12 }}>
                {formatDate(a.created_at)}
              </div>
            </div>
            <p className="muted" style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>
              {a.body}
            </p>
          </div>
        ))}
      </div>
    );
  };

  const renderProfile = () => {
    const prof = data.profile || {};
    return (
      <div className="animate-fade-in" style={{ maxWidth: 800 }}>
        <div className="card" style={{ marginBottom: 24 }}>
          <div className="fxb" style={{ marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 className="h2" style={{ marginBottom: 4 }}>
                Student Profile
              </h2>
              <p className="muted" style={{ fontSize: 13 }}>
                View and update your personal & guardian contact details
              </p>
            </div>
            <div className="fx" style={{ gap: 8 }}>
              {prof.batch_name && (
                <span
                  className="badge"
                  style={{
                    background: 'var(--color-primary-bg)',
                    color: 'var(--color-primary)',
                    fontWeight: 600,
                  }}
                >
                  Batch: {prof.batch_name}
                </span>
              )}
              {prof.roll_number && (
                <span
                  className="badge"
                  style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}
                >
                  Roll: {prof.roll_number}
                </span>
              )}
              {prof.institute_name && (
                <span
                  className="badge"
                  style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}
                >
                  🏫 {prof.institute_name}
                </span>
              )}
            </div>
          </div>

          {profileMsg.error && (
            <div
              style={{
                padding: '12px 16px',
                background: '#fee2e2',
                color: '#dc2626',
                borderRadius: 8,
                marginBottom: 16,
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              {profileMsg.error}
            </div>
          )}
          {profileMsg.success && (
            <div
              style={{
                padding: '12px 16px',
                background: '#d1fae5',
                color: '#059669',
                borderRadius: 8,
                marginBottom: 16,
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              {profileMsg.success}
            </div>
          )}

          <form onSubmit={handleSaveProfile}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: 'var(--color-primary)',
                marginBottom: 14,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
              }}
            >
              👤 Personal Information
            </div>
            <div className="g2" style={{ marginBottom: 16 }}>
              <div className="field">
                <label>
                  Full Name <span style={{ color: 'var(--color-error)' }}>*</span>
                </label>
                <input
                  type="text"
                  className="inp"
                  value={profileForm.full_name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, full_name: e.target.value }))}
                  placeholder="Your full name"
                />
              </div>
              <div className="field">
                <label>
                  Mobile Number <span style={{ color: 'var(--color-error)' }}>*</span>
                </label>
                <input
                  type="tel"
                  className="inp"
                  value={profileForm.phone}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))
                  }
                  placeholder="10-digit mobile number"
                />
              </div>
              <div className="field">
                <label>Email Address</label>
                <input
                  type="email"
                  className="inp"
                  value={prof.email || user?.email || ''}
                  disabled
                  style={{
                    background: 'var(--bg-secondary)',
                    cursor: 'not-allowed',
                    color: 'var(--text-tertiary)',
                  }}
                />
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4 }}>
                  Used for account sign in
                </div>
              </div>
              <div className="field">
                <label>Date of Birth</label>
                <input
                  type="date"
                  className="inp"
                  value={profileForm.date_of_birth}
                  onChange={(e) => setProfileForm((p) => ({ ...p, date_of_birth: e.target.value }))}
                />
              </div>
            </div>

            <div className="field" style={{ marginBottom: 24 }}>
              <label>Residential Address</label>
              <textarea
                className="inp"
                rows={2}
                value={profileForm.address}
                onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
                placeholder="Enter complete residential address"
              />
            </div>

            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: 'var(--color-primary)',
                marginBottom: 14,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
              }}
            >
              👨‍👩‍👧 Guardian / Parent Details
            </div>
            <div className="g2" style={{ marginBottom: 24 }}>
              <div className="field">
                <label>Parent / Guardian Name</label>
                <input
                  type="text"
                  className="inp"
                  value={profileForm.parent_name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, parent_name: e.target.value }))}
                  placeholder="Parent's full name"
                />
              </div>
              <div className="field">
                <label>Parent Mobile Number</label>
                <input
                  type="tel"
                  className="inp"
                  value={profileForm.parent_phone}
                  onChange={(e) =>
                    setProfileForm((p) => ({
                      ...p,
                      parent_phone: e.target.value.replace(/\D/g, '').slice(0, 10),
                    }))
                  }
                  placeholder="10-digit mobile number"
                />
              </div>
            </div>

            <div className="fx" style={{ gap: 12 }}>
              <button type="submit" className="btn bp" disabled={profileSaving}>
                {profileSaving ? 'Saving Changes...' : 'Save Profile Details'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  if (loading) return <progress aria-label="Loading account" />;
  if (error) return <p role="alert">{error}</p>;
  const reports = parent ? data.portfolio?.children : [data.portfolio];
  const next = (data.tests || [])
    .filter((t) => t.can_attempt || t.window_status === 'upcoming')
    .sort((a, b) => new Date(a.start_date || 0) - new Date(b.start_date || 0));
  return (
    <main className="exam-home">
      <h1 className="h1">
        {
          {
            home: parent ? 'Family overview' : 'My examinations',
            tests: 'Online tests',
            progress: 'Academic progress',
            profile: 'My profile',
            announcements: 'Announcements',
            leaderboard: parent ? 'Rankings' : 'Batch leaderboard',
          }[view]
        }
      </h1>
      {!parent && user.online_enabled === false && ['home','tests'].includes(view) && (
        <p className="card" role="status">Online tests are temporarily unavailable. Please contact your institute.</p>
      )}
      {view === 'home' && !parent && user.online_enabled !== false && (
        <section className="card">
          <header>
            <h2>Open and upcoming tests</h2>
            <Link to="/student/tests">All tests →</Link>
          </header>
          {next.length ? (
            next.slice(0, 4).map((t) => (
              <Link
                className="exam-row"
                key={t.id}
                to={t.can_attempt ? '/play-test/' + t.id : '/student/tests'}
              >
                <div>
                  <strong>{t.title}</strong>
                  <small>
                    {t.duration_min} min · {t.subject}
                  </small>
                </div>
                <b>{t.can_attempt ? 'Start test →' : 'Opens ' + new Date(t.start_date).toLocaleString()}</b>
              </Link>
            ))
          ) : (
            <p className="muted">No online tests due.</p>
          )}
        </section>
      )}
      {data.portfolio &&
        (reports.length ? (
          reports.map((r) => (
            <Progress
              key={r.student.id}
              parent={parent}
              compact={view === 'home'}
              ranking={view === 'leaderboard'}
              report={r}
            />
          ))
        ) : (
          <p>Ask the institute to link your child to this account.</p>
        ))}
      {view === 'tests' && user.online_enabled !== false && renderTests()}
      {view === 'announcements' && renderAnnouncements()}
      {view === 'profile' && renderProfile()}
      {view === 'leaderboard' && !parent && (
        <LeaderboardView
          data={(data.leaderboard?.top_scorers || []).map((s) => ({
            ...s,
            score_display: s.total_score + '%',
          }))}
          loading={false}
        />
      )}
      {user.omr_enabled !== false && ['home', 'tests', 'progress'].includes(view) && <Published />}
    </main>
  );
}
