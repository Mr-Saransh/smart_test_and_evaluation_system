const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const fixture = require('./auth.fixture.cjs');
let env, api, mail, db;
const email = 'trial@example.org';
const phone = '9123456789';
const password = 'TrialPass1!';
const new_password = 'AnotherPass2!';
const signup = { consent: true, email, phone, password, full_name: 'Trial User' };
const post = (path, body, token) => {
  const call = api.post('/api/auth/' + path).send(body);
  return token ? call.set('Authorization', 'Bearer ' + token) : call;
};
const me = token => api.get('/api/auth/me').set('Authorization', 'Bearer ' + token);
const lastCode = () => mail.messages.at(-1).text.match(/\d{6}/)[0];
let token, id;

before(async () => {
  env = await fixture();
  ({ mail, db } = env);
  api = request(env.app);
});
after(async () => env?.close());

test('upgrade 017 with existing records, preserve IDs and skip unrelated migrations', async () => {
  assert.deepEqual(env.upgraded, ['018_identity','023_email_recovery','024_public_forms']);
  const result = await db.query('SELECT public_id,institute_code FROM users JOIN institutes ON admin_id=users.id');
  assert.match(result.rows[0].public_id, /^\d{6}$/);
  assert.match(result.rows[0].institute_code, /^AVB\d{3,}$/);
  assert.deepEqual(await env.repeat(), []);
  assert.deepEqual((await db.query('SELECT public_id,institute_code FROM users JOIN institutes ON admin_id=users.id')).rows, result.rows);
});

test('trial signup, session restore, duplicate email and seven-day institute creation', async () => {
  await post('signup', { ...signup, consent: false }).expect(400);
  const { body } = await post('signup', signup).expect(201);
  token = body.token;
  assert.match(body.user.public_id, /^\d{6}$/);
  assert.equal((await me(token).expect(200)).body.public_id, body.user.public_id);
  await post('signup', { ...signup, email: email.toUpperCase() }).expect(409);
  const inst = (await api.post('/api/institutes').set('Authorization', 'Bearer ' + token)
    .send({ name: 'Example Institute' }).expect(201)).body;
  assert.equal(inst.subscription.trial_days_left, 7);
  assert.equal(inst.subscription.status, 'trial');
  const profile = data => api.put('/api/institutes/' + inst.id).set('Authorization', 'Bearer ' + token).send(data);
  await profile({ logo_url: 'http://example.org/logo.png' }).expect(400);
  await profile({ logo_url: 'https://example.org/logo.png' }).expect(200);
  const publicForm = await api.get('/api/institutes/enroll/' + inst.enrollment_slug).expect(200);
  assert.equal(publicForm.body.logo_url, 'https://example.org/logo.png');
  assert.equal((await profile({ logo_url: '' }).expect(200)).body.logo_url, null);
  id = { public_id: body.user.public_id, institute_code: inst.institute_code };
  assert.match(id.institute_code, /^AVB\d{3,}$/);
  assert.equal((await me(token)).body.institute_code, inst.institute_code);
});

test('password login with email, phone, institute ID and admin shortcuts', async () => {
  for (const credentials of [{ identifier: email.toUpperCase() }, { email }, { phone }, { identifier: '+91 ' + phone }, id]) {
    const res = await post('login', { ...credentials, password }).expect(200);
    assert.equal(res.body.user.public_id, id.public_id);
    assert.equal((await me(res.body.token).expect(200)).body.institute_code, id.institute_code);
  }
  await post('login', { ...id, institute_code: 'AVB99999', password }).expect(401);
  await post('login', { ...id, password, otp: '123456' }).expect(400);
  for (const identifier of ['admin','superadmin']) {
    assert.equal((await post('login', { identifier, password: 'FixturePass1!' }).expect(200)).body.user.role, 'super_admin');
  }
});

test('email verification, sign-in, purpose isolation and one-time use', async () => {
  await post('login/otp', id).expect(200);
  assert.equal(mail.messages.length, 0);
  await post('verify-email', {}, token).expect(200);
  await post('verify-email', { otp: lastCode() }, token).expect(200);
  assert.equal((await me(token)).body.email_verified, true);
  await post('login/otp', id).expect(200);
  const otp = lastCode();
  await post('verify-email', { otp }, token).expect(400);
  await post('reset', { email, otp, new_password }).expect(400);
  await post('login', { ...id, otp }).expect(200);
  await post('login', { ...id, otp }).expect(401);
});

test('an expired login OTP cannot be used, and disabled users lose access', async () => {
  await post('login/otp', id).expect(200);
  await db.query("UPDATE av_login_codes SET expires=now()-interval '1 minute'");
  await post('login', { ...id, otp: lastCode() }).expect(401);
  await db.query('DELETE FROM av_login_codes');
  const session = await post('login', { identifier: 'admin', password: 'FixturePass1!' }).expect(200);
  await db.query('UPDATE users SET is_active=false WHERE id=$1', [session.body.user.id]);
  await me(session.body.token).expect(401);
  await post('login', { identifier: 'admin', password: 'FixturePass1!' }).expect(401);
});

test('recovery is email-only and reports missing or failed delivery without retaining failed codes', async () => {
  await post('forgot', { phone }).expect(400);
  await post('reset', { phone, otp: '123456', new_password }).expect(400);
  mail.enabled = false;
  await post('forgot', { email }).expect(503);
  await post('login/otp', id).expect(503);
  mail.enabled = true;
  mail.fail = true;
  await post('forgot', { email }).expect(503);
  await post('login/otp', id).expect(503);
  mail.fail = false;
  assert.equal((await db.query('SELECT * FROM av_password_resets WHERE expires>now()')).rows.length, 0);
  assert.equal((await db.query('SELECT * FROM av_login_codes')).rows.length, 0);
});

test('reset cooldown, expiry, attempt cap, replay prevention and session revocation', async () => {
  const count = mail.messages.length;
  const unknown = await post('forgot', { email: 'unknown@example.org' }).expect(200);
  assert.deepEqual((await post('forgot', { email }).expect(200)).body, unknown.body);
  await post('forgot', { email }).expect(200);
  assert.equal(mail.messages.length, count + 1);
  for (let i = 0; i < 5; i++) {
    if (i === 2) {
      await db.query("UPDATE av_password_resets SET expires=now()+interval '8 minutes'");
      await post('forgot', { email }).expect(200);
      assert.equal(mail.messages.length, count + 2);
    }
    await post('reset', { email, otp: '000000', new_password }).set('X-Forwarded-For', '192.0.2.' + i).expect(400);
  }
  const replacementCode = mail.messages[count + 1].text.match(/\d{6}/)[0];
  assert.equal(mail.messages[count + 2].to, email);
  assert.match(mail.messages[count + 2].subject, /reset paused/);
  await db.query("UPDATE av_password_resets SET expires=now()+interval '8 minutes'");
  await post('forgot', { email }).expect(200);
  assert.equal(mail.messages.length, count + 3);
  await post('reset', { email, otp: replacementCode, new_password }).expect(400);
  await db.query("UPDATE av_password_resets SET expires=now()-interval '1 minute', last_attempt_at=now()-interval '11 minutes'");
  await post('reset', { email, otp: replacementCode, new_password }).expect(400);
  await post('forgot', { email: email.toUpperCase() }).expect(200);
  const data = { email, otp: lastCode(), new_password };
  await post('reset', data).expect(200);
  await post('reset', data).expect(400);
  await me(token).expect(401);
  await post('login', { email, password }).expect(401);
  const session = await post('login', { email, password: new_password }).expect(200);
  const changed = await post('change-password', { current_password: new_password, new_password: password }, session.body.token).expect(200);
  await me(session.body.token).expect(401);
  await me(changed.body.token).expect(200);
});

test('shared phone must match exactly one password', async () => {
  const second = await post('signup', { ...signup, email: 'other@example.org', password: new_password }).expect(201);
  assert.equal((await post('login', { phone, password: new_password }).expect(200)).body.user.id, second.body.user.id);
  await post('signup', { ...signup, email: 'duplicate@example.org' }).expect(201);
  await post('login', { phone, password }).expect(401);
  await post('login', { ...id, password }).expect(200);
});

async function checkDashboards() {
  for (const role of ['institute_admin', 'teacher', 'student', 'parent']) {
    const { body } = await post('login', { identifier: role === 'institute_admin' ? email : role + '@example.org', password }).expect(200);
    const scope = role === 'institute_admin' ? 'admin' : role;
    const path = '/api/dashboard/' + scope + (['teacher','admin'].includes(scope) ? '/' + body.user.institute_id : '');
    await api.get(path).set('Authorization', 'Bearer ' + body.token).expect(200);
    await api.get('/api/institutes/mine').set('Authorization', 'Bearer ' + body.token).expect(200);
  }
}

test('temporary student password, sibling phone, profile setup and all role dashboards after auth upgrade', async () => {
  const institute = (await db.query('SELECT id FROM institutes WHERE institute_code=$1', [id.institute_code])).rows[0].id;
  const users = {};
  for (const role of ['teacher','student','parent']) {
    const r = await db.query(`INSERT INTO users (role,full_name,phone,email,password_hash,must_reset_password)
      SELECT $1::text,$1::text,phone,$2,password_hash,$3 FROM users WHERE email=$4 RETURNING id`,
      [role, role+'@example.org', role === 'student', email]);
    users[role] = r.rows[0].id;
  }
  await db.query('INSERT INTO teachers(user_id,institute_id) VALUES ($1,$2)', [users.teacher,institute]);
  await db.query('INSERT INTO students(user_id,institute_id,parent_user_id) VALUES ($1,$2,$3)', [users.student,institute,users.parent]);
  const { body } = await post('login', { email: 'student@example.org', password }).expect(200);
  assert.equal(body.user.must_reset_password, true);
  const setup = t => api.post('/api/students/profile-setup').set('Authorization', 'Bearer ' + t).send({ full_name: 'Student', phone });
  await setup(body.token).expect(403);
  const changed = await post('change-password', { new_password: password }, body.token).expect(200);
  await setup(changed.body.token).expect(200);
  assert.equal((await me(changed.body.token)).body.profile_completed, true);
  await checkDashboards();
});

test('remaining non-auth migrations can be applied later', async () => {
  assert.equal((await env.finish()).length, 4);
  await checkDashboards();
});

test('public enrollment validates consent, institute, ticket, phone and per-address limit', async () => {
  const batch = await db.query(`INSERT INTO batches (name,institute_id) SELECT 'Math',id FROM institutes
    WHERE enrollment_slug='existing' RETURNING id, institute_id`);
  const { id: batch_id, institute_id } = batch.rows[0];
  await db.query("INSERT INTO courses (name,institute_id,batch_id) VALUES ('Algebra',$1,$2)", [institute_id,batch_id]);
  const { body } = await api.get('/api/institutes/enroll/existing').expect(200);
  assert.equal(body.city, 'Agartala');
  assert.equal(body.courses[0].name, 'Algebra');
  const data = { student_name: 'Example', student_phone: '+919123456789', consent: true, batch_id, form_token: body.form_token };
  const send = changes => api.post('/api/enrollment/request/existing').send({ ...data, ...changes });
  await send({ consent: false }).expect(400);
  await send({ website: 'spam' }).expect(400);
  await send({ student_phone: '123' }).expect(400);
  await send({ parent_phone: '123' }).expect(400);
  await send({ form_token: 'expired' }).expect(410);
  await new Promise(resolve => setTimeout(resolve, 1050));
  await send({ batch_id: require('node:crypto').randomUUID() }).expect(400);
  await send({}).expect(201);
  await send({ student_phone: '9876543210' }).expect(409);
  await send({ student_phone: '9123456789' }).expect(409);
  await send({}).expect(409);
  await send({}).expect(429).expect('Retry-After', /^\d+$/);
  await send({}).set('X-Forwarded-For','192.0.2.101').expect(409);
  const result = await db.query('SELECT * FROM enrollment_requests');
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].student_phone, '9123456789');
  assert.ok(result.rows[0].consent_at);
});
