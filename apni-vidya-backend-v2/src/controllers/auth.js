const identity = require('../services/identity');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../config/db');
const { getTransporter } = require('../services/email');

function validatePassword(password) {
  if (!password || password.length < 8) return false;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNum = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  return hasUpper && hasLower && hasNum && hasSpecial;
}

function generateToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, phone: user.phone, institute_code: user.institute_code, version: user.session_version ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

async function signup(req, res, next) {
  try {
    const { phone, email, password, full_name, role } = req.body;

    if (!phone || !email || !password || !full_name) {
      return res.status(400).json({ error: 'phone, email, password, and full_name are required' });
    }
    if (/[a-zA-Z]/.test(phone)) {
      return res.status(400).json({ error: 'Phone number cannot contain alphabets' });
    }
    if (!validatePassword(password)) {
      return res.status(400).json({ error: 'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }

    const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) {
      return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
    }

    const allowedRoles = ['institute_admin', 'teacher'];
    const userRole = role && allowedRoles.includes(role) ? role : 'institute_admin';

    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(password, salt);

    const existing = await db.query('SELECT 1 FROM users WHERE lower(email) = $1 LIMIT 1', [cleanEmail]);
    if (existing.rowCount) return res.status(409).json({ error: 'This email is already in use. Sign in or reset your password.' });

    const result = await db.query(
      `INSERT INTO users (phone, email, password_hash, role, full_name, signup_consent_at)
       VALUES ($1, $2, $3, $4, $5, now())
       RETURNING id, public_id, phone, email, role, full_name, created_at`,
      [cleanPhone, cleanEmail, password_hash, userRole, full_name.trim()]
    );

    const user = result.rows[0];
    const token = generateToken(user);

    res.status(201).json({ user, token });
  } catch (err) {
    if (err.code === '23505' && err.constraint === 'users_email_key') {
      return res.status(409).json({ error: 'This email is already in use. Sign in or reset your password.' });
    }
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { public_id, password, otp } = req.body;
    const invalid = () => res.status(401).json({
      error: !public_id ? 'Invalid email/phone or password' :
        otp ? 'Check your institute code and user ID. The email code may be incorrect or expired.' : 'Invalid institute code, user ID or password.',
    });

    let user;
    if (public_id) {
      user = await identity.lookup(req.body);
      if (!user) return invalid();
      const valid = otp ? await identity.consume(user, otp) : await bcrypt.compare(password, user.password_hash);
      if (!valid) return invalid();
    } else {
      let identifier = (req.body.identifier || req.body.phone || req.body.email).trim().toLowerCase();
      if (['admin', 'superadmin'].includes(identifier)) identifier = 'admin@apnividya.com';
      const byEmail = identifier.includes('@');
      const number = identifier.replace(/[ ()-]/g, '');
      if (!byEmail && !/^(?:\+?91|0)?\d{10}$/.test(number)) return invalid();
      const phone = number.slice(-10);
      const { rows } = byEmail
        ? await db.query('SELECT * FROM users WHERE lower(email)=$1 AND is_active LIMIT 2', [identifier])
        : await db.query('SELECT * FROM users WHERE phone=ANY($1::varchar[]) AND is_active LIMIT 7',
          [[phone, '+91'+phone, '91'+phone, '0'+phone, identifier]]);
      // Family members can share a number. Bound bcrypt work and never pick an arbitrary account.
      if (rows.length > (byEmail ? 1 : 6)) {
        return res.status(401).json({ error: 'Use your institute code and six-digit user ID to sign in.' });
      }
      const matches = [];
      for (const candidate of rows) {
        if (await bcrypt.compare(password, candidate.password_hash)) matches.push(candidate);
      }
      if (matches.length > 1) return res.status(401).json({ error: 'Shared phone number. Sign in with your email or institute code and user ID.' });
      if (!matches.length) return invalid();
      user = matches[0];
    }

    const link = public_id
      ? { institute_id: user.institute_id, institute_code: user.institute_code, batch_id: user.batch_id }
      : await identity.membership(user);
    if (!link && user.role !== 'super_admin') {
      const owned = user.role === 'institute_admin' &&
        (await db.query('SELECT FROM institutes WHERE admin_id=$1', [user.id])).rowCount;
      if (owned || ['student','parent'].includes(user.role)) {
        return res.status(403).json({ error: 'No active institute. Contact your administrator.' });
      }
    }
    const token = generateToken({ ...user, ...link });
    const userPayload = {
      id: user.id,
      phone: user.phone,
      email: user.email,
      role: user.role,
      full_name: user.full_name,
      must_reset_password: Boolean(user.must_reset_password),
      profile_completed: Boolean(user.profile_completed),
      email_verified: Boolean(user.email && user.email === user.verified_email),
    };

    Object.assign(userPayload, { public_id: user.public_id }, link);
    res.json({
      user: userPayload,
      token,
    });
  } catch (err) {
    next(err);
  }
}

async function me(req, res, next) {
  try {
    const result = await db.query(
      `SELECT id, public_id, phone, email, role, full_name, created_at, must_reset_password, profile_completed,
         (email IS NOT NULL AND email IS NOT DISTINCT FROM verified_email) AS email_verified,
         to_regclass('omr_exams') IS NOT NULL AS omr_enabled,
         to_regclass('online_attempts') IS NOT NULL AND to_regclass('omr_exams') IS NOT NULL AS online_enabled
       FROM users WHERE id = $1 AND is_active`,
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'User not found' });
    }
    
    const user = result.rows[0];
    user.must_reset_password = Boolean(user.must_reset_password);
    user.profile_completed = Boolean(user.profile_completed);

    // authenticate already checked membership for institute-scoped sessions.
    const { institute_id, institute_code, batch_id } = req.user;
    Object.assign(user, institute_code ? { institute_id, institute_code, batch_id } : await identity.membership(user));
    res.json(user);
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const { current_password, new_password } = req.body;
    if (!validatePassword(new_password)) {
      return res.status(400).json({ error: 'new_password must be at least 8 characters and include uppercase, lowercase, number, and special character.' });
    }

    const result = await db.query('SELECT * FROM users WHERE id = $1 AND is_active', [req.user.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    const user = result.rows[0];

    // If the account is not in forced-reset state, require the current password.
    if (!user.must_reset_password) {
      const valid = current_password && await bcrypt.compare(current_password, user.password_hash);
      if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(new_password, salt);
    const changed = await db.query(
      `UPDATE users SET password_hash=$1, must_reset_password=false, updated_at=now()
       WHERE id=$2 AND is_active AND session_version=$3 RETURNING session_version`,
      [hash, user.id, req.user.version ?? 0]
    );
    if (!changed.rowCount) return res.status(401).json({ error: 'Sign in again to change your password.' });
    res.json({ message: 'Password updated', token: generateToken({ ...req.user, ...changed.rows[0] }) });
  } catch (err) { next(err); }
}

async function forgotPassword(req, res, next) {
  try {
    const smtp = getTransporter();
    if (!smtp) return res.status(503).json({ error: 'Email recovery is unavailable. Contact your administrator.' });
    const acknowledge = () => res.json({ message: 'If the email matches an active account, check your inbox for a reset code.' });
    const { rows } = await db.query(
      'SELECT id,email FROM users WHERE lower(email)=$1 AND is_active LIMIT 2', [req.body.email]
    );
    if (rows.length !== 1) return acknowledge();
    const { id, email } = rows[0];
    const code = String(crypto.randomInt(100000, 1000000));
    const digest = await bcrypt.hash(code, 10);
    const issued = await db.query(
      `INSERT INTO av_password_resets(user_id,email,digest,expires)
       VALUES ($1,$2,$3,now()+interval '10 minutes')
       ON CONFLICT (user_id) DO UPDATE SET email=excluded.email,digest=excluded.digest,
         expires=excluded.expires
       WHERE av_password_resets.expires <= now()+interval '9 minutes'
         AND (av_password_resets.attempts < 5 OR av_password_resets.last_attempt_at IS NULL
              OR av_password_resets.last_attempt_at <= now()-interval '10 minutes')`,
      [id, email, digest]
    );
    if (!issued.rowCount) return acknowledge();
    try {
      await smtp.sendMail({
        from: process.env.SMTP_USER || process.env.SMTP_EMAIL,
        to: email,
        subject: 'Apni Vidya password reset',
        text: 'Your password reset code is ' + code + '. It expires in 10 minutes. Do not share it with anyone.',
      });
    } catch {
      // A delivery failure must not clear earlier verification failures.
      await db.query('UPDATE av_password_resets SET expires=now() WHERE user_id=$1 AND digest=$2', [id, digest]);
      console.error('[auth] Password reset email delivery failed');
      return res.status(503).json({ error: 'Email delivery is unavailable. Try again later.' });
    }
    return acknowledge();
  } catch (err) { next(err); }
}

async function resetPassword(req, res, next) {
  try {
    const { email, otp, new_password } = req.body;
    if (!validatePassword(new_password)) {
      return res.status(400).json({ error: 'Use at least 8 characters with uppercase, lowercase, number and special character.' });
    }
    const invalid = () => res.status(400).json({ error: 'Invalid or expired code. After five attempts, wait 10 minutes before requesting a new code.' });
    const { rows: [reset] } = await db.query(
      `UPDATE av_password_resets r SET
         attempts=CASE WHEN last_attempt_at IS NULL OR last_attempt_at <= now()-interval '10 minutes'
                       THEN 1 ELSE attempts+1 END,
         last_attempt_at=now()
       FROM users u WHERE u.id=r.user_id AND u.is_active AND u.email=r.email AND lower(u.email)=$1
         AND (r.attempts<5 OR r.last_attempt_at IS NULL OR r.last_attempt_at <= now()-interval '10 minutes')
         AND r.expires>now()
       RETURNING r.user_id,r.email,r.digest,r.attempts,u.session_version`, [email]
    );
    if (!reset) return invalid();
    if (!(await bcrypt.compare(otp, reset.digest))) {
      if (reset.attempts === 5) {
        console.warn('[auth] password_reset_locked', { userId: reset.user_id });
        try {
          await getTransporter()?.sendMail({
            from: process.env.SMTP_USER || process.env.SMTP_EMAIL,
            to: reset.email,
            subject: 'Apni Vidya password reset paused',
            text: 'Five incorrect codes were entered. Password recovery is paused for 10 minutes. '
              + 'Your password has not been changed by these attempts. If this was not you, contact your institute or platform support. Never share a sign-in or reset code.',
          });
        } catch {
          console.error('[auth] Reset lockout notification failed');
        }
      }
      return invalid();
    }
    // Updating the password increments the session version and deletes this code in the same statement.
    const result = await db.query(
      `UPDATE users u SET password_hash=$1,must_reset_password=false,updated_at=now()
       WHERE id=$2 AND session_version=$3 AND is_active AND EXISTS (
         SELECT FROM av_password_resets r WHERE r.user_id=u.id AND r.email=u.email
         AND r.digest=$4 AND r.expires>now() FOR UPDATE
       )`,
      [await bcrypt.hash(new_password, 10), reset.user_id, reset.session_version, reset.digest]
    );
    if (!result.rowCount) return invalid();
    return res.json({ message: 'Password reset successfully. You can now sign in.' });
  } catch (err) { next(err); }
}

module.exports = { signup, login, me, changePassword, forgotPassword, resetPassword };
