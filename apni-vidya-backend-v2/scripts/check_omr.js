// Usage after seed_omr.js on a disposable local database. Creates new tests.
require('./seed_omr').local();
const fs = require('fs'),
  assert = require('assert/strict'),
  { randomUUID } = require('crypto');
const app = require('../src/server'),
  db = require('../src/config/db'),
  request = require('supertest');
const { accounts: a, batch, institute } = JSON.parse(fs.readFileSync(process.argv[2]));
async function main() {
  const tokens = [];
  for (const [i, u] of a.entries()) {
    const { body } = await request(app)
      .post('/api/auth/login')
      .send({ identifier: u.email, password: u.password })
      .expect(200);
    assert.equal(body.user.public_id, u.public_id);
    tokens.push(body.token);
    if (i)
      await request(app)
        .post('/api/auth/login')
        .send({
          institute_code: u.institute_code.toLowerCase(),
          public_id: u.public_id,
          password: u.password,
        })
        .expect(200);
  }
  const api = async (index, path, data, status = 200) => {
    let r = request(app)
      [data ? 'post' : 'get']('/api/' + path)
      .set('Authorization', 'Bearer ' + tokens[index]);
    if (data) r = r.send(data);
    const res = await r;
    assert.equal(res.status, status, path + ' ' + res.status + ' ' + (res.body.error || ''));
    return res.body;
  };
  const sql = async (q, args) => (await db.query(q, args)).rows;
  const insert = async () =>
    (
      await sql(
        "INSERT INTO users(phone,role,full_name,password_hash) VALUES('0000000000','teacher','Allocation test','disabled') RETURNING id,public_id",
      )
    )[0];
  const testUsers = await Promise.all(Array.from({ length: 16 }, insert));
  const ids = new Set(testUsers.map((x) => x.public_id));
  assert.equal(ids.size, 16);
  await sql('DELETE FROM users WHERE id=$1', [testUsers[0].id]);
  const outsider = await insert();
  assert(!ids.has(outsider.public_id));
  await sql('INSERT INTO teachers(institute_id,user_id) VALUES($1,$2)', [institute, outsider.id]);
  const jwt = require('jsonwebtoken');
  tokens.push(jwt.sign({ id: outsider.id, role: 'teacher' }, process.env.JWT_SECRET));
  const foreign = (
    await sql("INSERT INTO institutes(name,admin_id,enrollment_slug) VALUES('Other',$1,$2) RETURNING id", [
      testUsers[1].id,
      randomUUID(),
    ])
  )[0];
  await sql("UPDATE users SET role='institute_admin' WHERE id=$1", [testUsers[1].id]);
  tokens.push(jwt.sign({ id: testUsers[1].id, role: 'institute_admin' }, process.env.JWT_SECRET));
  // Verify that a second teacher can see exactly the assigned batch, and can lose access again.
  const grant = async (ids) =>
    request(app)
      .put('/api/batches/' + batch)
      .set('Authorization', 'Bearer ' + tokens[1])
      .send({ additional_teachers: ids });
  const secondary = (await sql('SELECT id FROM teachers WHERE user_id=$1', [outsider.id]))[0].id;
  const staff = async (i) => api(i, 'dashboard/teacher/' + institute);
  assert.equal((await staff(7)).batches.length, 0);
  assert.equal((await grant([secondary])).status, 200);
  assert.deepEqual(
    (await staff(7)).batches.map((b) => b.id),
    [batch],
  );
  assert.ok((await api(7, 'batches/details/' + batch)).additional_teachers.includes(secondary));
  assert.equal((await grant([])).status, 200);
  assert.equal((await staff(7)).batches.length, 0);
  assert.equal((await api(1, 'dashboard/admin/' + institute)).batches[0].id, batch);
  await api(1, 'batches/all/' + institute);
  await api(2, 'batches/mine');
  await api(1, 'notifications/' + institute);
  await api(1, 'institutes/' + institute + '/billing-summary');
  await api(4, 'institutes/' + institute + '/billing-summary', null, 403);
  const zip = new (require('jszip'))();
  zip.file(
    '[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    'word/document.xml',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>1. Find the even number. (A) 1 (B) 2 (C) 3 (D) 5</w:t></w:r></w:p><w:p><w:r><w:t>Answer: B</w:t></w:r></w:p></w:body></w:document>',
  );
  const word = await request(app)
    .post('/api/questions/upload-document')
    .set('Authorization', 'Bearer ' + tokens[2])
    .attach('file', await zip.generateAsync({ type: 'nodebuffer' }), 'questions.docx')
    .expect(200);
  assert.equal(word.body.questions[0].correct_index, 1);
  const account = {
    name: 'Test Faculty',
    email: randomUUID() + '@example.invalid',
    phone: '9876500056',
    role: 'teacher',
    link: 'Science',
  };
  const preview = await api(1, 'auth/import-accounts', { rows: [account, account] });
  assert.equal(preview.errors[0].row, 3);
  assert.equal((await api(1, 'auth/import-accounts', { rows: [account] })).valid, 1);
  await api(2, 'auth/import-accounts', { rows: [account] }, 403);
  await api(4, 'tests/omr/queue-key', null, 403);
  await api(3, 'tests/omr/mine');
  await api(2, 'dashboard/report/weekly/' + institute);
  const parsed = await api(2, 'questions/extract-text', {
    text: 'Page 1 of 1\n1. Which number is even? (a) 1 (b) 2 (c) 3 (d) 5\nAnswer Key\n1. B',
  });
  const q = parsed.questions[0];
  assert.equal(q.correct_index, 1);
  assert.equal(q.options.length, 4);
  const exam = {
    batch_id: batch,
    title: 'OMR verification ' + randomUUID().slice(0, 8),
    subject: 'Math',
    date: '2026-12-27',
    duration_min: 50,
    marks: 1.25,
    negative: 0.25,
    penalize: false,
    sets: [...'ABCD'],
    paper: Array.from({ length: 100 }, (_, i) => ({
      text: q.text + ' #' + i,
      options: q.options,
      correct_index: 1,
      topic: 'Numbers',
      explanation: '',
    })),
  };
  const { id } = await api(2, 'tests/omr', exam);
  const prefix = 'tests/omr/' + id,
    detail = 'tests/' + id + '/result-detail';
  const action = (name, data, status) => api(2, prefix + '/' + name, data, status);
  await action('finalize', { revision: 0 });
  const { exam: e, rows } = await api(1, prefix);
  assert.equal(e.layout.pages.length, 2);
  for (const who of [3, 4, 7, 8]) await api(who, prefix, null, 403);
  await api(4, detail, null, 404);
  await api(4, 'tests/student/' + id, null, 404);
  await api(4, 'tests/' + id + '/submit', { answers: {} }, 404);
  await api(4, prefix + '/publish', {}, 403);
  await api(3, detail + '?student_id=' + a[5].student_id, null, 403);
  await action('publish', { revision: 0 }, 409);
  function scan(user, set, key) {
    const responses = e.mapping[set].map((r) => 'ABCD'[r.order.indexOf(key)]).join('');
    const pages = e.layout.pages.map((p, i) => ({
      code: p.code,
      id: user.public_id,
      set,
      detected: responses.slice(i * 80, i * 80 + 80),
      confidence: p.rows.map(() => 99),
    }));
    return {
      request_id: randomUUID(),
      public_id: user.public_id,
      set,
      responses,
      manual: false,
      reason: '',
      pages,
      score: 7777,
    };
  }
  const first = scan(a[4], 'C', 1);
  await action('scan', { ...first, pages: first.pages.slice(0, 1) }, 400);
  await action('scan', { ...first, set: 'A' }, 400);
  await action('scan', { ...first, public_id: '000000' }, 400);
  await action('scan', { ...first, responses: '?' + first.responses.slice(1) }, 400);
  assert.equal((await action('scan', first)).score, 125);
  await action('scan', first);
  await action('scan', scan(a[4], 'C', 1), 409);
  const replacement = { ...scan(a[4], 'C', 1), replace: first.request_id, reason: 'Explicit replacement' };
  await action('scan', replacement);
  assert.equal((await action('scan', scan(a[5], 'D', 0))).score, -25);
  const device = randomUUID();
  await action('session', { open: true, device });
  await api(1, prefix + '/review', { absent: [a[6].student_id], revision: 3 }, 409);
  await action('session', { open: false, device, reason: 'Synced' });
  await action('review', { absent: [], revision: 3 }, 400);
  await action('review', { absent: [a[6].student_id], revision: 3 });
  await action('publish', { revision: 4 });
  await action('publish', { revision: 4 });
  assert.equal((await sql('SELECT * FROM announcements WHERE title LIKE $1', ['%' + exam.title])).length, 1);
  const paperDetail = await api(4, detail);
  assert.equal(paperDetail.score, 125);
  assert.equal(paperDetail.analytics.speed, null);
  assert.equal(paperDetail.analytics.total, 100);
  assert.equal(paperDetail.analytics.peerCount, 1);
  assert.equal(paperDetail.analytics.format, 'OMR');
  assert.deepEqual(await api(4, detail + '?summary=1'), { analytics: paperDetail.analytics });
  assert.equal((await api(3, detail + '?student_id=' + a[4].student_id)).score, 125);
  assert.equal((await api(6, detail)).absent, true);
  const board = await api(4, 'leaderboard/mine');
  assert(board.top_scorers.some((s) => s.student_id === a[4].student_id));
  const correction = { key: 'A'.repeat(100), reason: 'Key verification', revision: 4 };
  assert.equal((await action('key', correction)).changes.length, 2);
  await action('key', { ...correction, confirm: true });
  assert.equal((await api(2, prefix + '/history')).keys.length, 2);
  const after = await api(4, detail);
  assert.equal(after.rank, 2);
  assert.equal(after.score, -25);
  assert.deepEqual((await api(2, prefix)).exam.mapping, e.mapping);
  await api(4, 'dashboard/student');
  await api(2, 'dashboard/report/batch/' + batch);
  const home = await api(4, 'dashboard/student');
  assert.ok(home.performance.tests_taken > 0);
  assert.equal(home.swot.weaknesses[0].accuracy, 0);
  const family = await api(3, 'dashboard/parent');
  assert.ok(family.children.some((r) => r.student.id === a[4].student_id));
  const published = (await staff(2)).exams.find((row) => row.id === id);
  assert.equal(published.absent, 1);
  assert.equal(published.participants, 2);
  await api(2, 'tests/omr/trends');
  await api(2, 'leaderboard/' + institute);
  await api(1, 'leaderboard/' + institute);
  await api(8, 'leaderboard/' + institute, null, 403);
  const size = await sql(`SELECT sum(pg_column_size(t)) bytes FROM omr_scans t WHERE test_id=$1`, [id]);
  console.log(
    '100 questions, scan bytes including both pages and confidences for three scans',
    size[0].bytes,
  );
  const online = await api(
    2,
    'tests',
    {
      institute_id: institute,
      batch_id: batch,
      subject: 'Math',
      title: 'Online verification',
      question_ids: [e.paper[0].id],
    },
    201,
  );
  const future = await api(
    2,
    'tests',
    {
      institute_id: institute,
      batch_id: batch,
      subject: 'Math',
      title: 'Scheduled practice',
      start_date: new Date(Date.now() + 86400000).toISOString(),
      question_ids: [e.paper[0].id],
    },
    201,
  );
  await api(4, 'tests/student/' + future.id, null, 400);
  await api(4, 'tests/' + future.id + '/submit', { answers: {} }, 409);
  const prefixOnline = 'tests/' + online.id;
  const takePath = 'tests/student/' + online.id;
  const start = (i) => api(i, prefixOnline + '/start', { attempt_number: 1 });
  const send = (i, id, status = 200) =>
    api(
      i,
      prefixOnline + '/submit',
      {
        attempt_id: id,
        answers: { [e.paper[0].id]: 1 },
        time_taken_min: 999,
        started_at: '2099-01-01',
      },
      status,
    );
  assert.deepEqual((await api(4, takePath)).questions, []);
  await send(4, null, 409);
  const [take, again] = await Promise.all([start(4), start(4)]);
  assert.equal(take.attempt.id, again.attempt.id);
  assert.equal(take.attempt.deadline, (await api(4, takePath)).attempt.deadline);
  assert(!('correct_index' in take.questions[0]));
  await send(5, take.attempt.id, 409);
  const submitted = await send(4, take.attempt.id);
  assert.equal(submitted.stats.correct, 1);
  assert.notEqual(submitted.time_taken_min, 999);
  await send(4, take.attempt.id, 409);
  const timed = await start(5);
  await sql(
    "UPDATE online_attempts SET started_at=started_at-interval '2 hours',deadline=deadline-interval '2 hours' WHERE id=$1",
    [timed.attempt.id],
  );
  await send(5, timed.attempt.id, 409);
  await api(5, prefixOnline + '/start', { attempt_number: 1 }, 409);
  await sql("UPDATE tests SET end_date=now()+interval '5 minutes' WHERE id=$1", [online.id]);
  const shortened = await start(6);
  assert.equal(shortened.attempt.deadline, shortened.test.end_date);
  await sql("UPDATE tests SET end_date=now()-interval '1 second' WHERE id=$1", [online.id]);
  await send(6, shortened.attempt.id, 409);
  assert.equal((await sql('SELECT id FROM test_submissions WHERE test_id=$1', [online.id])).length, 1);
  console.log(
    'Passed attempt start, concurrency, reload, ownership, replay, duration and scheduled deadline',
  );

  const reportPath = prefixOnline + '/result-detail';
  const cbt = await api(4, reportPath + '?attempt=1');
  assert.equal(cbt.analytics.format, 'CBT');
  assert.equal(cbt.analytics.accuracy, 100);
  assert.equal(cbt.analytics.peerMean, null);
  assert.equal(cbt.analytics.readiness, 66.7);
  assert.equal(cbt.analytics.change, 120);
  assert.equal(cbt.analytics.approximate, false);
  assert.deepEqual(await api(4, reportPath + '?summary=1'), { analytics: cbt.analytics });
  await api(4, reportPath + '?attempt=2', null, 404);
  await api(4, reportPath + '?attempt=0', null, 400);
  await api(4, reportPath + '?student_id=' + a[5].student_id, null, 403);
  await sql(`INSERT INTO test_submissions(test_id,student_id,answers,score,max_marks,attempt_number)
     SELECT test_id,student_id,'{}'::jsonb,0,max_marks,2 FROM test_submissions WHERE test_id=$1`, [online.id]);
  assert.equal((await api(4, reportPath)).submission.attempt_number, 2);
  assert.equal((await api(4, reportPath + '?attempt=1')).submission.attempt_number, 1);
  console.log(
    'Passed identity, isolation, extraction, multi-page scans, receipts, publication, reports, ranking, regrade and online submission',
  );
}
main()
  .catch((e) => {
    console.error(e.stack);
    process.exitCode = 1;
  })
  .finally(() => db.pool.end());
