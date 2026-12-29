const { topicEvidence } = require('../services/studentAnalytics');
const crypto = require('crypto');
const db = require('../config/db');
const { hasInstituteAccess, getStudentForUser, getStudentsForParent } = require('../utils/access');

// Assemble a full performance snapshot for one student.
async function buildStudentReport(studentId) {
  const studentRow = await db.query(
    `SELECT s.*, u.full_name, u.phone, b.name AS batch_name, to_regclass('omr_exams') IS NOT NULL AS has_omr
     FROM students s JOIN users u ON s.user_id = u.id
     LEFT JOIN batches b ON s.batch_id = b.id WHERE s.id = $1`,
    [studentId],
  );
  if (studentRow.rows.length === 0) return null;
  const student = studentRow.rows[0];
  const omr = student.has_omr;

  const tests = await db.query(
    `SELECT t.id test_id,ts.attempt_number,${omr ? 't.exam_type' : "'online'"} AS exam_type,t.title, t.subject, ts.score, ts.max_marks, ts.rank, ts.submitted_at,
            ROUND(100.0 * ts.score / NULLIF(ts.max_marks,0), 1) AS percentage
     FROM test_submissions ts JOIN tests t ON ts.test_id = t.id
     WHERE ts.student_id = $1 AND t.is_published ORDER BY ts.submitted_at DESC`,
    [studentId],
  );

  // Keep skipped responses out of accuracy. The scan distinguishes invalid
  // marks from blanks even though both are null in the stored answer map.
  const topicRows = await db.query(
    `SELECT coalesce(nullif(q.topic,''),nullif(q.chapter,''),q.subject,t.subject) AS topic,
            ts.answers->>q.id::text AS answer, q.correct_index
     FROM test_submissions ts JOIN tests t ON t.id=ts.test_id
     JOIN test_questions tq ON tq.test_id=t.id JOIN questions q ON q.id=tq.question_id
     WHERE ts.student_id=$1 AND t.is_published AND q.type='mcq'
     ${omr ? `AND t.exam_type='online'
     UNION ALL
     SELECT coalesce(nullif(o.paper->((item->>'i')::int)->>'topic',''),t.subject),
            CASE substr(scan.responses,ord::int,1)
              WHEN '-' THEN NULL WHEN 'X' THEN 'invalid'
              ELSE item->'order'->>(ascii(substr(scan.responses,ord::int,1))-65) END,
            ascii(substr(k.answers,(item->>'i')::int+1,1))-65
     FROM omr_scans scan JOIN tests t ON t.id=scan.test_id
     JOIN omr_exams o ON o.test_id=t.id JOIN omr_keys k ON k.test_id=t.id AND k.version=o.version
     CROSS JOIN LATERAL jsonb_array_elements(o.mapping->scan.paper_set::text) WITH ORDINALITY AS m(item,ord)
     WHERE scan.student_id=$1 AND scan.current AND t.is_published AND o.stage='Published'` : ''}`,
    [studentId],
  );
  const topics = Object.create(null);
  for (const r of topicRows.rows) {
    const key = r.topic || 'General';
    if (!topics[key]) topics[key] = { topic: key, attempts: 0, correct: 0 };
    if (r.answer == null) continue;
    topics[key].attempts++;
    if (Number(r.answer) === r.correct_index) topics[key].correct++;
  }
  const swot = Object.values(topics)
    .map((t) => {
      const accuracy = t.attempts ? Math.round((t.correct / t.attempts) * 1000) / 10 : 0;
      return {
        topic: t.topic,
        accuracy,
        flag: topicEvidence(t.correct, t.attempts).label,
      };
    })
    .sort((a, b) => a.accuracy - b.accuracy);

  const avgPct = tests.rows.length
    ? Math.round((tests.rows.reduce((s, t) => s + (Number(t.percentage) || 0), 0) / tests.rows.length) * 10) /
      10
    : 0;

  const { rows: upcoming } = omr ? await db.query(
    `SELECT t.title,t.subject,o.exam_date::text FROM omr_roster r JOIN omr_exams o ON o.test_id=r.test_id
     JOIN tests t ON t.id=r.test_id WHERE r.student_id=$1 AND o.stage='Ready'
     AND o.exam_date >= CURRENT_DATE ORDER BY o.exam_date`,
    [studentId],
  ) : { rows: [] };
  return {
    upcoming,
    student: { id: student.id, name: student.full_name, phone: student.phone, batch: student.batch_name },
    performance: {
      tests_taken: tests.rows.length,
      average_pct: avgPct,
      recent_tests: tests.rows.slice(0, 10),
    },
    swot: {
      strengths: swot.filter((t) => t.flag === 'strength'),
      weaknesses: swot.filter((t) => t.flag === 'weakness'),
    },
  };
}

// Student dashboard (own report).
async function studentDashboard(req, res, next) {
  try {
    const student = await getStudentForUser(req.user.id, db, req.user.institute_id);
    if (!student) return res.status(403).json({ error: 'No student profile' });
    res.json(await buildStudentReport(student.id));
  } catch (err) {
    next(err);
  }
}

// Parent dashboard (reports for all their children).
async function parentDashboard(req, res, next) {
  try {
    const kids = await getStudentsForParent(req.user.id);
    const reports = [];
    for (const k of kids) if (!req.user.institute_id || k.institute_id===req.user.institute_id) reports.push(await buildStudentReport(k.id));
    res.json({ children: reports });
  } catch (err) {
    next(err);
  }
}

// Teacher report for a single student (admin/teacher pulling any student in their institute).
// Or parent pulling report for one of their children.
async function studentReport(req, res, next) {
  try {
    const { student_id } = req.params;
    const { hasStudentAccess } = require('../utils/access');

    if (!(await hasStudentAccess(req.user, student_id))) {
      return res.status(403).json({ error: 'Not authorized to view this student' });
    }
    res.json(await buildStudentReport(student_id));
  } catch (err) {
    next(err);
  }
}

// Teacher overview across a whole batch: avg score, weakest topics.
async function batchReport(req, res, next) {
  try {
    const { batch_id } = req.params;
    const inst = await db.query('SELECT institute_id FROM batches WHERE id = $1', [batch_id]);
    if (inst.rows.length === 0) return res.status(404).json({ error: 'Batch not found' });
    if (!(await require('../utils/access').hasBatchAccess(req.user, batch_id))) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const perf = await db.query(
      `SELECT u.full_name AS student_name, s.id AS student_id,
              ROUND(AVG(100.0 * ts.score / NULLIF(ts.max_marks,0)), 1) AS avg_pct,
              COUNT(ts.id) AS tests_taken
       FROM students s JOIN users u ON s.user_id = u.id
       LEFT JOIN test_submissions ts ON ts.student_id = s.id AND ts.test_id IN (SELECT id FROM tests WHERE batch_id=$1 AND is_published)
       WHERE s.batch_id = $1 GROUP BY s.id, u.full_name ORDER BY avg_pct DESC NULLS LAST`,
      [batch_id],
    );

    // Weakest topics batch-wide.
    const topicRows = await db.query(
      `SELECT coalesce(o.paper->(tq.position-1)->>'topic',q.topic) topic, q.subject,
     CASE WHEN o.test_id IS NULL THEN q.correct_index ELSE ascii(substr(k.answers,tq.position,1))-65 END AS correct_index, q.id AS qid, ts.answers
       FROM test_submissions ts
       JOIN tests t ON ts.test_id = t.id AND t.batch_id = $1 AND t.is_published
       JOIN test_questions tq ON tq.test_id = t.id
       JOIN questions q ON tq.question_id = q.id
     LEFT JOIN omr_exams o ON o.test_id=t.id LEFT JOIN omr_keys k ON k.test_id=o.test_id AND k.version=o.version`,
      [batch_id],
    );
    const topics = Object.create(null);
    for (const r of topicRows.rows) {
      const key = r.topic || r.subject;
      if (!topics[key]) topics[key] = { topic: key, attempts: 0, correct: 0 };
      const ans = r.answers ? r.answers[r.qid] : undefined;
      if (ans === undefined || ans === null) continue;
      topics[key].attempts++;
      if (ans === r.correct_index) topics[key].correct++;
    }
    const weakTopics = Object.values(topics)
      .map((t) => ({
        topic: t.topic,
        accuracy: t.attempts ? Math.round((t.correct / t.attempts) * 1000) / 10 : 0,
      }))
      .sort((a, b) => a.accuracy - b.accuracy);

    res.json({
      students: perf.rows,
      weakest_topics: weakTopics.slice(0, 5),
    });
  } catch (err) {
    next(err);
  }
}

// Generate (or fetch) a shareable portfolio token for a student.
async function enablePortfolio(req, res, next) {
  try {
    const { student_id } = req.params;
    const inst = await db.query('SELECT institute_id, portfolio_token FROM students WHERE id = $1', [
      student_id,
    ]);
    if (inst.rows.length === 0) return res.status(404).json({ error: 'Student not found' });

    // Student can enable their own; admin/teacher can enable for their institute's students.
    const isOwner = req.user.role === 'student' && (await getStudentForUser(req.user.id))?.id === student_id;
    const isStaff =
      ['institute_admin', 'teacher'].includes(req.user.role) &&
      (await require('../utils/access').hasStudentAccess(req.user, student_id));
    if (!isOwner && !isStaff) return res.status(403).json({ error: 'Not authorized' });

    let token = inst.rows[0].portfolio_token;
    if (!token) {
      token = crypto.randomBytes(12).toString('hex');
      await db.query('UPDATE students SET portfolio_token = $1 WHERE id = $2', [token, student_id]);
    }
    res.json({ portfolio_token: token, share_path: `/portfolio/${token}` });
  } catch (err) {
    next(err);
  }
}

// Public portfolio by token (no auth) — scores and achievements.
async function publicPortfolio(req, res, next) {
  try {
    const { token } = req.params;
    const s = await db.query('SELECT id FROM students WHERE portfolio_token = $1', [token]);
    if (s.rows.length === 0) return res.status(404).json({ error: 'Portfolio not found' });
    const report = await buildStudentReport(s.rows[0].id);
    delete report.student.phone;
    delete report.upcoming;
    res.json(report);
  } catch (err) {
    next(err);
  }
}

async function weeklyReport(req, res, next) {
  try {
    const { institute_id } = req.params;
    const { hasInstituteAccess } = require('../utils/access');

    if (!(await hasInstituteAccess(req.user, institute_id))) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const teacher = req.user.role === 'teacher' ? req.user.id : null;
    const assigned = teacher
      ? (
          await db.query(
            `SELECT b.id FROM batches b JOIN teachers t ON t.institute_id=b.institute_id
    WHERE b.institute_id=$1 AND t.user_id=$2 AND (b.teacher_id=t.id OR EXISTS(SELECT FROM batch_faculty s WHERE s.batch_id=b.id AND s.teacher_id=t.id))`,
            [institute_id, teacher],
          )
        ).rows.map((b) => b.id)
      : [];
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d.toISOString().split('T')[0]);
    }

    const tests = await db.query(
      `SELECT DATE(ts.submitted_at) as day, COUNT(ts.id) as submissions, AVG(100.0 * ts.score / NULLIF(ts.max_marks,0)) as avg_score
       FROM test_submissions ts
       JOIN tests t ON ts.test_id = t.id
       WHERE t.is_published AND t.institute_id = $1 AND ts.submitted_at >= NOW() - INTERVAL '7 days' AND ($2::uuid IS NULL OR t.batch_id=ANY($3::uuid[]))
       GROUP BY DATE(ts.submitted_at)`,
      [institute_id, teacher, assigned],
    );

    const testMap = tests.rows.reduce((acc, r) => {
      // Handle Date object conversion correctly
      const dateStr = typeof r.day === 'string' ? r.day.split('T')[0] : r.day.toISOString().split('T')[0];
      acc[dateStr] = r;
      return acc;
    }, {});

    const trend = days.map((day) => ({
      day,
      avg_score: testMap[day] ? Math.round(Number(testMap[day].avg_score)) : null,
      submissions: testMap[day] ? Number(testMap[day].submissions) : 0,
    }));

    res.json({ trend });
  } catch (err) {
    next(err);
  }
}

async function staffDashboard(req, res, next) {
  try {
    const institute = req.params.institute_id || req.user.institute_id;
    if (!(await hasInstituteAccess(req.user, institute)))
      return res.status(403).json({ error: 'Institute access denied' });
    const faculty = req.user.role === 'teacher' ? req.user.id : null;
    // A staged authentication upgrade may precede exam and faculty migrations.
    const { rows: [features] } = await db.query(
      "SELECT to_regclass('batch_faculty') IS NOT NULL AS faculty, to_regclass('omr_exams') IS NOT NULL AS omr"
    );
    const { rows: batches } = await db.query(
      `
      SELECT b.id,b.name,
        (SELECT COUNT(*)::int FROM students s WHERE s.batch_id=b.id) students,
        COUNT(ts.id)::int submissions,
        ROUND(AVG(100.0*ts.score/NULLIF(ts.max_marks,0)),1) average,
        COUNT(DISTINCT t.id)::int exams
      FROM batches b
      LEFT JOIN tests t ON t.batch_id=b.id AND t.is_published
      LEFT JOIN test_submissions ts ON ts.test_id=t.id
      WHERE b.institute_id=$1 AND b.is_active AND ($2::uuid IS NULL OR EXISTS(
        SELECT FROM teachers f WHERE f.user_id=$2 AND f.institute_id=b.institute_id AND
        (b.teacher_id=f.id ${features.faculty ? 'OR EXISTS(SELECT FROM batch_faculty a WHERE a.batch_id=b.id AND a.teacher_id=f.id)' : ''})))
      GROUP BY b.id ORDER BY b.name`,
      [institute, faculty],
    );
    const { rows: exams } = await db.query(
      features.omr ? `
      SELECT t.id,t.batch_id,t.title,t.subject,t.exam_type,b.name batch,t.start_date,t.end_date,
        o.exam_date::text, o.stage,
        CASE WHEN o.stage IS NOT NULL THEN o.stage
             WHEN t.status='completed' OR t.end_date<NOW() THEN 'Closed'
             WHEN t.start_date>NOW() THEN 'Scheduled'
             WHEN t.status='active' THEN 'Open' ELSE 'Draft' END state,
        (SELECT COUNT(DISTINCT student_id)::int FROM test_submissions WHERE test_id=t.id) participants,
        (SELECT COUNT(*)::int FROM omr_roster WHERE test_id=t.id AND absent) absent,
        (SELECT COUNT(*)::int FROM omr_roster WHERE test_id=t.id) eligible,
        (SELECT COUNT(*)::int FROM omr_scans WHERE test_id=t.id AND current) scanned
      FROM tests t JOIN batches b ON b.id=t.batch_id LEFT JOIN omr_exams o ON o.test_id=t.id
      WHERE t.institute_id=$1 AND t.batch_id=ANY($2::uuid[])
      ORDER BY t.created_at DESC` : `
      SELECT t.id,t.batch_id,t.title,t.subject,'online' AS exam_type,b.name batch,t.start_date,t.end_date,
        CASE WHEN t.status='completed' OR t.end_date<NOW() THEN 'Closed'
             WHEN t.start_date>NOW() THEN 'Scheduled'
             WHEN t.status='active' THEN 'Open' ELSE 'Draft' END state,
        (SELECT COUNT(DISTINCT student_id)::int FROM test_submissions WHERE test_id=t.id) participants
      FROM tests t JOIN batches b ON b.id=t.batch_id
      WHERE t.institute_id=$1 AND t.batch_id=ANY($2::uuid[]) ORDER BY t.created_at DESC`,
      [institute, batches.map((b) => b.id)],
    );
    res.json({ batches, exams });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  studentDashboard,
  parentDashboard,
  studentReport,
  batchReport,
  enablePortfolio,
  publicPortfolio,
  weeklyReport,
  adminDashboard: staffDashboard,
  teacherDashboard: staffDashboard,
  buildStudentReport,
};
