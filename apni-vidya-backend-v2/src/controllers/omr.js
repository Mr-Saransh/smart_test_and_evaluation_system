const { studentAnalytics } = require('../services/studentAnalytics');
const { z } = require('zod');
const db = require('../config/db');
const { hasBatchAccess } = require('../utils/access');
const { membership } = require('../services/identity');
const { layout, mappings, grade, letters } = require('../services/omr');
const uuid = z.string().uuid();
const str = (max) => z.string().trim().max(max);
const points = z.number().min(0).max(10000).multipleOf(0.001);
const form = z.object({
  title: str(200).min(1),
  subject: str(100).min(1),
  batch_id: uuid,
  date: z.iso.date(),
  duration_min: z.number().int().positive().max(1440),
  marks: points.positive(),
  negative: points,
  penalize: z.boolean(),
  sets: z
    .array(z.enum([...letters]))
    .min(1)
    .max(4)
    .refine((a) => new Set(a).size === a.length),
  paper: z
    .array(
      z.object({
        id: uuid.optional(),
        text: str(5000),
        options: z.array(str(2000)).length(4),
        topic: str(150),
        explanation: str(4000),
        correct_index: z.number().int().min(0).max(3).nullable(),
      }),
    )
    .min(1)
    .max(800),
});
const page = z.object({
  code: str(64),
  id: z.string().regex(/^[0-9?]{6}$/),
  set: z.string().regex(/^[ABCD?]$/),
  detected: z.string().regex(/^[ABCD?X-]{1,80}$/),
  confidence: z.array(z.number().int().min(0).max(100)).max(80),
});
const scan = z.object({
  request_id: uuid,
  public_id: z.string().regex(/^\d{6}$/),
  set: z.enum([...letters]),
  responses: z.string().regex(/^[ABCDX-]{1,800}$/),
  reason: str(350),
  replace: uuid.optional(),
  manual: z.boolean(),
  pages: z.array(page).max(10),
});
const check = (condition, message, status = 400) => {
  if (!condition) throw Object.assign(new Error(message), { status });
};
const select = (
  extra = '',
) => `SELECT ${extra}t.*,o.*,o.exam_date::text as date,b.name batch,i.name institute,k.answers AS key
 FROM tests t JOIN omr_exams o ON o.test_id=t.id JOIN batches b ON b.id=t.batch_id AND b.institute_id=t.institute_id
 JOIN institutes i ON i.id=b.institute_id AND i.is_active
 LEFT JOIN omr_keys k ON k.test_id=t.id AND k.version=o.version`;
const roster = `SELECT r.*,s.request_id,s.paper_set,s.responses,g.score::float8 score,g.counts,
 CASE WHEN s.request_id IS NOT NULL THEN rank() OVER(ORDER BY g.score DESC NULLS LAST) END AS rank
 FROM omr_roster r LEFT JOIN omr_scans s ON s.test_id=r.test_id AND s.student_id=r.student_id AND s.current
 LEFT JOIN omr_grades g ON g.request_id=s.request_id AND g.version=$2 WHERE r.test_id=$1 ORDER BY g.score DESC NULLS LAST,r.full_name,r.student_id`;
function endpoint(fn) {
  return async (req, res, next) => {
    let c;
    try {
      c = await db.getClient();
      await c.query('BEGIN');
      const user = req.user;
      const u = (
        await c.query(
          'SELECT role FROM users WHERE id=$1 AND is_active AND NOT coalesce(must_reset_password,false)',
          [user.id],
        )
      ).rows[0];
      check(u?.role === user.role, 'Account unavailable', 403);
      const link = user.institute_id ? user : await membership(user, user.institute_code, c);
      check(link, 'No active institute', 403);
      const query = async (sql, args) => (await c.query(sql, args)).rows;
      let e;
      if (req.params.id) {
        const id = uuid.parse(req.params.id);
        e = (
          await query(select() + ' WHERE t.id=$1 AND i.id=$2 FOR UPDATE OF o', [id, link.institute_id])
        )[0];
        check(e && (await hasBatchAccess(user, e.batch_id, c)), 'No access to examination', 403);
      }
      const data = await fn({
        query,
        c,
        e,
        user,
        inst: link.institute_id,
        body: req.body || {},
        params: req.query,
      });
      await c.query('COMMIT');
      res.set('Cache-Control', 'no-store').json(data);
    } catch (err) {
      if (c) await c.query('ROLLBACK');
      next(err);
    } finally {
      c?.release();
    }
  };
}
exports.mine = endpoint(async ({ user, inst, query }) =>
  query(
    `SELECT r.student_id,r.full_name,t.title,t.subject,t.id,o.exam_date::text date,r.absent,ts.score,ts.rank,t.total_marks
 FROM omr_roster r JOIN students s ON s.id=r.student_id JOIN tests t ON t.id=r.test_id AND t.institute_id=s.institute_id
 JOIN omr_exams o ON o.test_id=t.id LEFT JOIN test_submissions ts ON ts.student_id=r.student_id AND ts.test_id=t.id
 WHERE o.stage='Published' AND t.institute_id=$2 AND ${user.role === 'student' ? 's.user_id' : 's.parent_user_id'}=$1 ORDER BY o.exam_date DESC`,
    [user.id, inst],
  ),
);
const allowed = `($2::uuid IS NULL OR EXISTS(SELECT FROM teachers f WHERE f.user_id=$2 AND f.institute_id=b.institute_id
 AND (b.teacher_id=f.id OR EXISTS(SELECT FROM batch_faculty l WHERE l.batch_id=b.id AND l.teacher_id=f.id))))`;
exports.queueKey = endpoint(({ inst, user }) => ({
  key: require('node:crypto')
    .createHmac('sha256', process.env.JWT_SECRET)
    .update('omr-local:' + inst + ':' + user.id)
    .digest('base64'),
}));
exports.list = endpoint(({ query, inst, user }) =>
  query(
    `SELECT t.id,t.title,t.batch_id,t.subject,b.name batch,o.exam_date::text date,o.stage,o.sets,t.total_marks
 FROM tests t JOIN batches b ON b.id=t.batch_id AND b.institute_id=t.institute_id JOIN omr_exams o ON o.test_id=t.id
 WHERE t.institute_id=$1 AND ${allowed} ORDER BY t.created_at DESC`,
    [inst, user.role === 'teacher' ? user.id : null],
  ),
);
exports.trends = endpoint(({ query, inst, user, params }) =>
  query(
    `
 WITH published AS (
  SELECT t.id,t.batch_id,t.title,t.subject,b.name batch,t.exam_type,t.institute_id,
  coalesce(o.exam_date,t.start_date::date,t.created_at::date)::text date
  FROM tests t JOIN batches b ON b.id=t.batch_id AND b.institute_id=t.institute_id
  LEFT JOIN omr_exams o ON o.test_id=t.id
  WHERE t.institute_id=$1 AND ${allowed} AND t.is_published AND (t.exam_type='online' OR o.stage='Published')
 ), results AS (
  SELECT ts.test_id,ts.student_id,ts.score,ts.max_marks,ts.rank,ts.attempt_number,false absent FROM test_submissions ts
  UNION ALL SELECT r.test_id,r.student_id,NULL,NULL,NULL,1,true FROM omr_roster r WHERE absent
 )
 SELECT t.*,u.full_name,u.public_id,s.id student_id,ts.score,ts.max_marks,ts.rank,ts.attempt_number,ts.absent,
 round(ts.score*100/nullif(ts.max_marks,0),2) pct
 FROM published t JOIN results ts ON ts.test_id=t.id
 JOIN students s ON s.id=ts.student_id AND s.institute_id=t.institute_id JOIN users u ON u.id=s.user_id
 ORDER BY t.date DESC,t.id,ts.rank,s.id,ts.attempt_number LIMIT 500 OFFSET $3`,
    [
      inst,
      user.role === 'teacher' ? user.id : null,
      z.coerce
        .number()
        .int()
        .nonnegative()
        .parse(params.offset || 0),
    ],
  ),
);
// A device may disconnect after opening the camera. Keep publication blocked
// until the operator explicitly finishes and the local queue has drained.
async function sessions(query, id) {
  return query(
    'SELECT s.device,s.actor,s.opened_at,u.full_name FROM omr_sessions s JOIN users u ON s.actor=u.id WHERE test_id=$1',
    [id],
  );
}
exports.session = endpoint(async ({ query, e, user, body }) => {
  const device = uuid.parse(body.device);
  if (body.open === true) {
    check(['Scanning', 'Ready', 'Review'].includes(e.stage), 'Scanning unavailable', 409);
    await query('INSERT INTO omr_sessions(test_id,device,actor) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [
      e.id,
      device,
      user.id,
    ]);
  } else {
    const actor = body.actor || user.id;
    check(
      actor === user.id || user.role === 'institute_admin',
      'Only an administrator can close another scanner',
      403,
    );
    const reason = str(300).min(1).parse(body.reason);
    await query('DELETE FROM omr_sessions WHERE test_id=$1 AND device=$2 AND actor=$3', [
      e.id,
      device,
      actor,
    ]);
    await query("INSERT INTO omr_events VALUES($1,$2,now(),'close scanner',$3)", [
      e.id,
      user.id,
      { device, actor, reason },
    ]);
  }
  return { sessions: await sessions(query, e.id) };
});
exports.detail = endpoint(async ({ query, e, params }) => {
  const offset = z.coerce
    .number()
    .int()
    .nonnegative()
    .parse(params.offset || 0);
  const rows = await query(roster + ' LIMIT 200 OFFSET $3', [e.id, e.version, offset]);
  if (!offset) e.sessions = await sessions(query, e.id);
  return { exam: offset ? undefined : e, rows };
});
exports.history = endpoint(async ({ query, e }) => ({
  scans: await query(
    `SELECT s.*,g.version,g.score,u.full_name actor_name,r.full_name,r.public_id FROM omr_scans s
 JOIN omr_roster r ON r.student_id=s.student_id AND r.test_id=s.test_id
 JOIN omr_grades g USING(request_id) JOIN users u ON s.actor=u.id WHERE s.test_id=$1 ORDER BY s.created_at DESC,g.version DESC`,
    [e.id],
  ),
  keys: await query(
    'SELECT k.*,u.full_name FROM omr_keys k JOIN users u ON k.actor=u.id WHERE test_id=$1 ORDER BY version DESC',
    [e.id],
  ),
}));
exports.save = endpoint(async ({ query, c, e, inst, user, body }) => {
  const d = form.parse(body);
  check(!e || (e.stage === 'Draft' && e.revision === body.revision), 'Draft has changed. Reload.', 409);
  check(
    (await hasBatchAccess(user, d.batch_id, c)) &&
      (
        await query('SELECT id FROM batches WHERE id=$1 AND institute_id=$2 AND is_active', [
          d.batch_id,
          inst,
        ])
      ).length,
    'Invalid batch',
    403,
  );
  const args = [
    d.title,
    d.subject,
    d.batch_id,
    d.duration_min,
    d.marks,
    d.negative,
    (Math.round(d.marks * 1000) * d.paper.length) / 1000,
  ];
  const id =
    e?.id ||
    (
      await query(
        `INSERT INTO tests(title,subject,batch_id,duration_min,marks_per_question,negative_marks_per_question,total_marks,institute_id,created_by,exam_type,is_published)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'omr',false) RETURNING id`,
        [...args, inst, user.id],
      )
    )[0].id;
  if (e)
    await query(
      'UPDATE tests SET title=$1,subject=$2,batch_id=$3,duration_min=$4,marks_per_question=$5,negative_marks_per_question=$6,total_marks=$7 WHERE id=$8',
      [...args, id],
    );
  await query(
    `INSERT INTO omr_exams(test_id,exam_date,penalize_invalid,sets,paper) VALUES($1,$2,$3,$4,$5)
 ON CONFLICT(test_id) DO UPDATE SET exam_date=$2,penalize_invalid=$3,sets=$4,paper=$5,revision=omr_exams.revision+1`,
    [id, d.date, d.penalize, d.sets, JSON.stringify(d.paper)],
  );
  return { id };
});
exports.finalize = endpoint(async ({ query, e, user, body }) => {
  check(e.stage === 'Draft' && e.revision === body.revision, 'Reload draft', 409);
  const ids = new Set();
  for (const [i, q] of e.paper.entries()) {
    check(
      q.text &&
        q.options.every(Boolean) &&
        new Set(q.options.map((x) => x.toLowerCase())).size === 4 &&
        q.correct_index != null,
      'Review question ' + (i + 1),
    );
    const prior =
      q.id &&
      !ids.has(q.id) &&
      (await query('SELECT * FROM questions WHERE id=$1 AND institute_id=$2', [q.id, e.institute_id]))[0];
    if (
      !prior ||
      ['text', 'options', 'correct_index', 'explanation', 'topic'].some(
        (k) => JSON.stringify(prior[k] ?? '') !== JSON.stringify(q[k]),
      )
    ) {
      q.id = (
        await query(
          `INSERT INTO questions(institute_id,created_by,subject,text,options,correct_index,topic,explanation,source)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,'omr') RETURNING id`,
          [
            e.institute_id,
            user.id,
            e.subject,
            q.text,
            JSON.stringify(q.options),
            q.correct_index,
            q.topic,
            q.explanation,
          ],
        )
      )[0].id;
    }
    ids.add(q.id);
    await query('INSERT INTO test_questions(test_id,question_id,position) VALUES($1,$2,$3)', [
      e.id,
      q.id,
      i + 1,
    ]);
  }
  const rows = await query(
    `INSERT INTO omr_roster(test_id,student_id,public_id,full_name)
 SELECT $1,s.id,u.public_id,u.full_name FROM students s JOIN users u ON s.user_id=u.id
 WHERE s.batch_id=$2 AND s.institute_id=$3 AND u.is_active AND u.role='student' RETURNING student_id`,
    [e.id, e.batch_id, e.institute_id],
  );
  check(rows.length, 'No eligible students in batch');
  await query("UPDATE omr_exams SET stage='Ready',paper=$2,mapping=$3,layout=$4 WHERE test_id=$1", [
    e.id,
    JSON.stringify(e.paper),
    mappings(e.id, e.paper, e.sets),
    layout(e.id, e.paper.length),
  ]);
  await query("INSERT INTO omr_keys VALUES($1,1,$2,$3,'Finalized',now())", [
    e.id,
    e.paper.map((q) => letters[q.correct_index]).join(''),
    user.id,
  ]);
  return { id: e.id };
});
async function record(query, e, s) {
  const g = grade(e, s.paper_set, s.responses, e.key);
  await query('INSERT INTO omr_grades VALUES($1,$2,$3,$4,$5)', [
    s.request_id,
    e.version,
    g.score,
    g.max,
    g.counts,
  ]);
  return g.score;
}
exports.scan = endpoint(async ({ query, e, user, body }) => {
  const d = scan.parse(body);
  const old = (await query('SELECT * FROM omr_scans WHERE request_id=$1', [d.request_id]))[0];
  const student = (
    await query('SELECT * FROM omr_roster WHERE test_id=$1 AND public_id=$2', [e.id, d.public_id])
  )[0];
  check(student, 'ID is outside the exam roster');
  if (old) {
    check(
      old.actor === user.id &&
        old.test_id === e.id &&
        old.student_id === student.student_id &&
        old.responses === d.responses &&
        old.paper_set === d.set,
      'Request ID in use',
      409,
    );
    return { saved: true };
  }
  check(['Ready', 'Scanning', 'Review'].includes(e.stage), 'Scanning unavailable', 409);
  check(e.sets.includes(d.set) && d.responses.length === e.paper.length, 'Invalid set or response count');
  const pages = e.layout.pages;
  check(d.manual ? !d.pages.length : d.pages.length === pages.length, 'Incomplete page group');
  let corrected = d.manual || !!d.replace || student.absent;
  let offset = 0;
  for (const [i, p] of d.pages.entries()) {
    check(
      p.code === pages[i].code &&
        p.detected.length === pages[i].rows.length &&
        p.confidence.length === p.detected.length,
      'Incorrect sheet or layout',
    );
    if (pages.length > 1)
      check(p.id === d.public_id && p.set === d.set, 'All pages must have matching, readable IDs and sets');
    corrected ||=
      p.id !== d.public_id ||
      p.set !== d.set ||
      p.detected !== d.responses.slice(offset, offset + p.detected.length) ||
      /[?X]/.test(p.detected) ||
      p.confidence.some((v) => v < 40);
    offset += p.detected.length;
  }
  check(!corrected || d.reason, 'Add a review reason');
  const prior = (
    await query('SELECT request_id FROM omr_scans WHERE test_id=$1 AND student_id=$2 AND current', [
      e.id,
      student.student_id,
    ])
  )[0];
  check(prior?.request_id === d.replace, 'Duplicate or changed submission. Review before replacement.', 409);
  if (prior) await query('UPDATE omr_scans SET current=false WHERE request_id=$1', [d.replace]);
  await query('UPDATE omr_roster SET absent=false WHERE test_id=$1 AND student_id=$2', [
    e.id,
    student.student_id,
  ]);
  const s = (
    await query(
      `INSERT INTO omr_scans(request_id,test_id,student_id,actor,pages,paper_set,responses,reason)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        d.request_id,
        e.id,
        student.student_id,
        user.id,
        JSON.stringify(d.pages),
        d.set,
        d.responses,
        d.reason,
      ],
    )
  )[0];
  await query("UPDATE omr_exams SET stage='Scanning',revision=revision+1 WHERE test_id=$1", [e.id]);
  return { saved: true, score: await record(query, e, s) };
});

exports.review = endpoint(async ({ query, e, body, user }) => {
  check(
    ['Ready', 'Scanning', 'Review'].includes(e.stage) && body.revision === e.revision,
    'Reload results',
    409,
  );
  check(!(await sessions(query, e.id)).length, 'Finish scanning and sync every device first', 409);
  const ids = z.array(uuid).parse(body.absent);
  const missing = await query(
    'SELECT student_id FROM omr_roster r WHERE test_id=$1 AND NOT EXISTS(SELECT FROM omr_scans s WHERE s.test_id=r.test_id AND s.student_id=r.student_id AND current)',
    [e.id],
  );
  check(
    ids.length === missing.length && missing.every((r) => ids.includes(r.student_id)),
    'Review missing students',
  );
  await query('UPDATE omr_roster SET absent=true WHERE test_id=$1 AND student_id=ANY($2::uuid[])', [
    e.id,
    ids,
  ]);
  await query("UPDATE omr_exams SET stage='Review',revision=revision+1 WHERE test_id=$1", [e.id]);
  await query("INSERT INTO omr_events VALUES($1,$2,now(),'review',$3)", [e.id, user.id, JSON.stringify(ids)]);
  return { ok: true };
});
async function publishScores(query, e) {
  const rows = await query(roster, [e.id, e.version]);
  check(rows.length && rows.every((r) => (r.absent ? !r.request_id : r.score != null)), 'Unresolved results');
  const data = rows
    .filter((r) => !r.absent)
    .map((r) => ({ ...r, answers: grade(e, r.paper_set, r.responses, e.key).answers }));
  await query(
    `INSERT INTO test_submissions(test_id,student_id,answers,score,max_marks,rank,time_taken_min,started_at,status)
 SELECT $1,x.student_id,x.answers,x.score,$2,x.rank,NULL,NULL,'evaluated' FROM jsonb_to_recordset($3)
 AS x(student_id uuid, answers jsonb,score numeric,rank int)
 ON CONFLICT(test_id,student_id,attempt_number) DO UPDATE SET answers=excluded.answers,score=excluded.score,rank=excluded.rank`,
    [e.id, e.total_marks, JSON.stringify(data)],
  );
}
exports.publish = endpoint(async ({ query, e, user, body }) => {
  if (e.stage === 'Published') return { ok: true };
  check(e.stage === 'Review' && e.revision === body.revision, 'Finish review before publication', 409);
  check(!(await sessions(query, e.id)).length, 'An active scanner must finish first', 409);
  await publishScores(query, e);
  await query("UPDATE omr_exams SET stage='Published',published_at=now() WHERE test_id=$1", [e.id]);
  await query("UPDATE tests SET is_published=true,status='completed',updated_at=now() WHERE id=$1", [e.id]);
  await query(
    'INSERT INTO announcements(institute_id,batch_id,created_by,title,body) VALUES($1,$2,$3,$4,$5)',
    [
      e.institute_id,
      e.batch_id,
      user.id,
      'Results published · ' + e.title,
      'Open your dashboard to review your OMR result.',
    ],
  );
  return { ok: true };
});
exports.key = endpoint(async ({ query, e, user, body }) => {
  check(e.key && body.revision === e.revision, 'Refresh the exam before editing the key', 409);
  const key = str(800)
    .regex(/^[ABCD]+$/)
    .parse(body.key);
  check(key !== e.key && key.length === e.paper.length, 'Select a new answer');
  const rows = (await query(roster, [e.id, e.version])).filter((r) => r.request_id);
  const changes = rows
    .map((r) => ({
      student: r.full_name,
      id: r.public_id,
      before: r.score,
      after: grade(e, r.paper_set, r.responses, key).score,
    }))
    .filter((r) => r.before !== r.after);
  if (body.confirm !== true) return { changes };
  const reason = str(350).min(1).parse(body.reason);
  e.version++;
  e.key = key;
  await query('INSERT INTO omr_keys(test_id,version,answers,actor,reason) VALUES($1,$2,$3,$4,$5)', [
    e.id,
    e.version,
    key,
    user.id,
    reason,
  ]);
  await query('UPDATE omr_exams SET version=$2,revision=revision+1 WHERE test_id=$1', [e.id, e.version]);
  for (const r of rows) await record(query, e, r);
  if (e.stage === 'Published') await publishScores(query, e);
  return { changes };
});
exports.report = async (req, res, studentId) => {
  const { test_id } = req.params;
  const result = await db.query(
    select(
      'r.full_name,r.absent,s.responses,s.paper_set,ts.rank,ts.submitted_at,(SELECT avg(score) FROM test_submissions WHERE test_id=t.id) average,',
    ) +
      ` JOIN omr_roster r ON r.test_id=t.id AND r.student_id=$2
 LEFT JOIN omr_scans s ON s.student_id=r.student_id AND s.test_id=t.id AND s.current
 LEFT JOIN test_submissions ts ON ts.test_id=t.id AND ts.student_id=r.student_id
 WHERE t.id=$1 AND o.stage='Published'`,
    [test_id, studentId],
  );
  const e = result.rows[0];
  if (!e) return res.status(404).json({ error: 'Published result unavailable' });
  const { title, subject, full_name, absent, rank, average, paper_set, version, date } = e;
  const summary = { omr: true, title, subject, full_name, absent, rank, average, paper_set, version, date };
  if (absent) return res.json(summary);
  const { questions, counts, score, max } = grade(e, paper_set, e.responses, e.key);
  const analytics = await studentAnalytics(db, e, {
    student_id: studentId, score, max_marks: max, rank, submitted_at: e.submitted_at,
  }, questions);
  if (req.query.summary === '1') return res.set('Cache-Control', 'no-store').json({ analytics });
  res.set('Cache-Control', 'no-store').json({ ...summary, questions, counts, score, max, analytics });
};
