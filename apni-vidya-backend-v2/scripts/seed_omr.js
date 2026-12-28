// Local development only. Never log credentials or use the deployment URL.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const assert = require('node:assert/strict');
const request = require('supertest');
const fs = require('fs');
const path = require('path');
function local() {
  const url = new URL(process.env.DATABASE_URL);
  assert(
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
      !url.search &&
      ['development', 'test'].includes(process.env.NODE_ENV),
    'Use an isolated local PostgreSQL database',
  );
}
async function main() {
  local();
  const db = require('../src/config/db'),
    app = require('../src/server');
  const q = async (sql, p) => (await db.query(sql, p)).rows[0];
  const output = path.join(require('os').tmpdir(), '.av-omr-' + crypto.randomUUID() + '.json');
  const accounts = [];
  const tag = crypto.randomBytes(4).toString('hex');
  async function account(name, role) {
    const email = name + tag + '@example.invalid',
      password = crypto.randomBytes(15).toString('base64url') + '#Aa7';
    const u = await q(
      'INSERT INTO users(phone,email,role,full_name,password_hash,profile_completed) VALUES($1,$2,$3,$4,$5,true) RETURNING id,public_id',
      [String(crypto.randomInt(7000000000, 9999999999)), email, role, name, await bcrypt.hash(password, 10)],
    );
    accounts.push({ ...u, role, email, password });
    return u;
  }
  const root = await account('Director', 'super_admin'),
    admin = await account('Manager', 'institute_admin');
  const inst = await q(
    "INSERT INTO institutes(name,admin_id,enrollment_slug) VALUES('Vidya Practice Centre',$1,$2) RETURNING *",
    [admin.id, tag],
  );
  const teacher = await account('Tara', 'teacher');
  const faculty = await q('INSERT INTO teachers(user_id,institute_id) VALUES($1,$2) RETURNING id', [
    teacher.id,
    inst.id,
  ]);
  const batch = await q(
    "INSERT INTO batches(institute_id,name,teacher_id) VALUES($1,'Class 8 Maths',$2) RETURNING id",
    [inst.id, faculty.id],
  );
  const parent = await account('Reema', 'parent');
  for (const name of ['Asha', 'Vihaan', 'Neha']) {
    const u = await account(name, 'student');
    const s = await q(
      'INSERT INTO students(user_id,institute_id,batch_id,parent_user_id) VALUES($1,$2,$3,$4) RETURNING id',
      [u.id, inst.id, batch.id, name === 'Asha' ? parent.id : null],
    );
    accounts.at(-1).student_id = s.id;
  }
  for (const u of accounts) if (u.id !== root.id) u.institute_code = inst.institute_code;
  const a = accounts[2];
  const login = await request(app)
    .post('/api/auth/login')
    .send({ institute_code: a.institute_code.toLowerCase(), public_id: a.public_id, password: a.password })
    .expect(200);
  const post = (p, data) =>
    request(app)
      .post('/api/tests/omr' + p)
      .set('Authorization', 'Bearer ' + login.body.token)
      .send(data)
      .expect(200);
  const draft = {
    title: 'Number sense',
    subject: 'Mathematics',
    date: new Date().toISOString().slice(0, 10),
    batch_id: batch.id,
    marks: 1.25,
    negative: 0.25,
    duration_min: 30,
    sets: [...'ABCD'],
    penalize: false,
    paper: Array.from({ length: 12 }, (_, i) => {
      const n = i + 2,
        product = i % 2 === 0,
        result = product ? n * 3 : n + 3;
      return {
        text: 'Calculate ' + n + (product ? ' x ' : ' + ') + '3.',
        options: [result - 1, result, result + 1, result + 2].map(String),
        correct_index: 1,
        topic: product ? 'Multiplication' : 'Addition',
        explanation: 'The result is ' + result + '.',
      };
    }),
  };
  const {
    body: { id },
  } = await post('', draft);
  await post('/' + id + '/finalize', { revision: 0 });
  fs.writeFileSync(
    output,
    JSON.stringify({ accounts, batch: batch.id, institute: inst.id, exam: id }, null, 2),
    { mode: 0o600, flag: 'wx' },
  );
  console.log('Local accounts saved privately at ' + output);
  await db.pool.end();
}
module.exports = { local };
if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
