const db = require('../config/db');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { getTransporter } = require('./email');

async function membership(user, code, client = db) {
  const condition = {
    institute_admin: 'i.admin_id=u.id',
    teacher: 'EXISTS(SELECT FROM teachers t WHERE t.institute_id=i.id AND t.user_id=u.id)',
    parent: 'EXISTS(SELECT FROM students p WHERE p.institute_id=i.id AND p.parent_user_id=u.id)',
    student: 's.id IS NOT NULL',
  }[user.role];
  if (!condition) return null;
  const result = await client.query(
    `SELECT i.id institute_id,i.institute_code,s.batch_id FROM users u
 JOIN institutes i ON i.is_active LEFT JOIN students s ON s.institute_id=i.id AND s.user_id=u.id
 WHERE u.id=$1 AND ($2::text IS NULL OR i.institute_code=upper($2)) AND ${condition} ORDER BY i.created_at LIMIT 1`,
    [user.id, code || null],
  );
  return result.rows[0];
}
async function lookup(body) {
  const { public_id, institute_code } = body;
  if (!/^\d{6}$/.test(public_id) || !/^AVB\d{3,19}$/i.test(institute_code)) return;
  const u = (await db.query('SELECT * FROM users WHERE public_id=$1 AND is_active', [public_id])).rows[0];
  if (!u) return;
  const link = await membership(u, institute_code);
  if (link) return { ...u, ...link };
}
async function issue(req, res, next) {
  try {
    const smtp = getTransporter();
    if (!smtp) return res.status(503).json({ error: 'Email delivery is not configured.' });
    const verifying = !!req.user;
    const u = verifying
      ? (await db.query('SELECT * FROM users WHERE id=$1 AND is_active', [req.user.id])).rows[0]
      : await lookup(req.body);
    if (verifying && u) {
      Object.assign(u, await membership(u, req.user.institute_code));
      if (!u.email || !u.institute_id)
        return res.status(400).json({ error: 'Institute and email are required' });
      if (req.body.otp) {
        if (!(await consume({ ...u, verified_email: u.email }, req.body.otp)))
          return res.status(400).json({ error: 'Invalid or expired code' });
        await db.query('UPDATE users SET verified_email=email WHERE id=$1 AND email=$2', [u.id, u.email]);
        return res.json({ verified: true });
      }
    }
    const ok = () =>
      res.json({
        message:
          'Only verified email addresses can receive codes. If none arrives, sign in with your password and verify your email.',
      });
    if (!u?.email || (!verifying && u.email !== u.verified_email)) return ok();
    const code = String(crypto.randomInt(100000, 1000000));
    const result = await db.query(
      `INSERT INTO av_login_codes(user_id,institute_id,email,digest,expires)
 VALUES($1,$2,$3,$4,now()+interval '5 minutes') ON CONFLICT(user_id) DO UPDATE SET
 digest=excluded.digest,institute_id=excluded.institute_id,email=excluded.email,expires=excluded.expires,attempts=0
 WHERE av_login_codes.expires<now()+interval '4 minutes' RETURNING user_id`,
      [u.id, u.institute_id, u.email, await bcrypt.hash(code, 10)],
    );
    if (!result.rowCount && verifying)
      return res.status(429).json({ error: 'Wait one minute before requesting another code' });
    if (result.rowCount)
      await smtp.sendMail({
        from: process.env.SMTP_USER || process.env.SMTP_EMAIL,
        to: u.email,
        subject: 'Apni Vidya sign-in',
        text: 'Your code is ' + code + '. It expires in five minutes. Do not share it.',
      });
    ok();
  } catch (e) {
    next(e);
  }
}
async function consume(u, otp) {
  if (!u.email || u.verified_email !== u.email) return false;
  const row = (
    await db.query(
      `UPDATE av_login_codes SET attempts=attempts+1 WHERE user_id=$1 AND institute_id=$2 AND email=$3 AND expires>now() AND attempts<5 RETURNING digest`,
      [u.id, u.institute_id, u.email],
    )
  ).rows[0];
  return (
    !!row &&
    (await bcrypt.compare(otp, row.digest)) &&
    (
      await db.query('DELETE FROM av_login_codes WHERE user_id=$1 AND digest=$2 AND expires>now()', [
        u.id,
        row.digest,
      ])
    ).rowCount === 1
  );
}
module.exports = { membership, lookup, issue, consume };
