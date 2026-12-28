const { z } = require('zod');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { sendCredentialsEmail } = require('../services/email');
const { membership } = require('../services/identity');
const schema = z.object({
  role: z.enum(['teacher', 'student', 'parent', 'institute_admin']),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200).toLowerCase(),
  phone: z.string().regex(/^[6-9]\d{9}$/),
  link: z.string().trim().max(120),
});
// All rows are validated before allocation. Parent links use an existing student number.
module.exports = async (req, res, next) => {
  let c;
  try {
    const rows = z.array(z.unknown()).min(1).max(50).parse(req.body.rows);
    c = await db.getClient();
    await c.query('BEGIN');
    const q = async (sql, args) => (await c.query(sql, args)).rows;
    const root = req.user.role === 'super_admin';
    if (
      !(await q('SELECT id FROM users WHERE id=$1 AND is_active AND role=$2', [req.user.id, req.user.role]))
        .length
    )
      throw Object.assign(Error('Account inactive'), { status: 403 });
    const inst = root ? null : (await membership(req.user, req.user.institute_code, c))?.institute_id;
    if (!root && !inst) throw Object.assign(Error('Institute membership required'), { status: 403 });
    const seen = new Set(),
      errors = [],
      clean = [];
    for (const [i, row] of rows.entries()) {
      const report = (message) => errors.push({ row: i + 2, message });
      const parsed = schema.safeParse(row);
      if (!parsed.success) {
        report('Check ' + parsed.error.issues.map((e) => e.path[0]).join(', '));
        continue;
      }
      const d = parsed.data;
      if (root !== (d.role === 'institute_admin')) {
        report('Role unavailable');
        continue;
      }
      if (seen.has(d.email) || (await q('SELECT FROM users WHERE lower(email)=$1', [d.email])).length) {
        report('Duplicate email');
        continue;
      }
      seen.add(d.email);
      if (d.role === 'student') {
        const batches = await q(
          'SELECT id FROM batches WHERE institute_id=$1 AND is_active AND lower(name)=lower($2)',
          [inst, d.link],
        );
        if (batches.length !== 1) {
          report('Choose a unique active batch name');
          continue;
        }
        d.batch = batches[0].id;
      }
      if (d.role === 'parent') {
        const children = d.link.split(',').map((v) => v.trim());
        const owned = await q(
          'SELECT s.id FROM students s JOIN users u ON u.id=s.user_id WHERE s.institute_id=$1 AND u.public_id=ANY($2::text[]) AND s.parent_user_id IS NULL',
          [inst, children],
        );
        if (owned.length !== children.length || children.some((id) => seen.has(id))) {
          report('Unknown or already linked child ID');
          continue;
        }
        children.forEach((id) => seen.add(id));
        d.children = owned.map((s) => s.id);
      }
      if (root && !d.link) {
        report('Institute name is required');
        continue;
      }
      clean.push(d);
    }
    if (errors.length || req.body.confirm !== true) {
      await c.query('ROLLBACK');
      return res.json({ errors, valid: clean.length });
    }
    const created = [];
    for (const d of clean) {
      const password = crypto.randomBytes(16).toString('base64url') + '#3Aa';
      const [u] = await q(
        `INSERT INTO users(phone,email,full_name,role,password_hash,profile_completed,must_reset_password) VALUES($1,$2,$3,$4,$5,true,true) RETURNING id,public_id`,
        [d.phone, d.email, d.name, d.role, await bcrypt.hash(password, 10)],
      );
      let institute = inst;
      if (root)
        institute = (
          await q('INSERT INTO institutes(admin_id,name,enrollment_slug) VALUES($1,$2,$3) RETURNING id', [
            u.id,
            d.link,
            crypto.randomUUID(),
          ])
        )[0].id;
      if (d.role === 'student')
        await q('INSERT INTO students(user_id,institute_id,batch_id) VALUES($1,$2,$3)', [
          u.id,
          inst,
          d.batch,
        ]);
      if (d.role === 'teacher')
        await q('INSERT INTO teachers(user_id,institute_id,subject) VALUES($1,$2,$3)', [u.id, inst, d.link]);
      if (d.role === 'parent') {
        const links = await q(
          'UPDATE students SET parent_user_id=$1 WHERE id=ANY($2::uuid[]) AND institute_id=$3 AND parent_user_id IS NULL RETURNING id',
          [u.id, d.children, inst],
        );
        if (links.length !== d.children.length)
          throw Object.assign(Error('Parent links changed. Review again.'), { status: 409 });
      }
      const [profile] = await q('SELECT name,institute_code FROM institutes WHERE id=$1', [institute]);
      created.push({ email: d.email, public_id: u.public_id, password, ...profile });
    }
    await c.query('COMMIT');
    c.release();
    c = null;
    for (let i = 0; i < created.length; i += 5)
      await Promise.all(
        created.slice(i, i + 5).map(async (row) => {
          const delivered = await sendCredentialsEmail({
            to: row.email,
            password: row.password,
            instituteName: row.name + ' · ' + row.institute_code + ' · ' + row.public_id,
            loginUrl: (process.env.FRONTEND_URL || process.env.APP_URL || '').split(',')[0] + '/login',
          });
          if (delivered.success) delete row.password;
        }),
      );
    res.set('Cache-Control', 'no-store').json({ created });
  } catch (err) {
    if (c) await c.query('ROLLBACK');
    next(err);
  } finally {
    c?.release();
  }
};
