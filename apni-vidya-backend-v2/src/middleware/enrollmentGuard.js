const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { ipKey } = require('./rateLimit');

function keyedHash(value) {
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update(value).digest('hex');
}

// A separate signing key keeps a public form ticket unusable as a login token.
function issueForm(slug) {
  return jwt.sign({ slug, id: crypto.randomUUID() }, keyedHash('enrollment-form'), {
    expiresIn: '1h', notBefore: 1,
  });
}

function checkForm(req, res, next) {
  try {
    const form = jwt.verify(req.body.form_token, keyedHash('enrollment-form'), { algorithms: ['HS256'] });
    if (form.slug !== req.params.slug) throw new Error('Wrong institute');
    req.formId = form.id;
    next();
  } catch (err) {
    if (err.name === 'NotBeforeError') return res.status(400).json({ error: 'Wait a moment and submit again.' });
    return res.status(410).json({ error: 'Your form has expired. Renew the form and try again.' });
  }
}

// Shared by all server instances, including requests that fail validation.
async function limitEnrollment(req, res, next) {
  try {
    const result = await db.query(`
      INSERT INTO enrollment_limits AS l (address_key,started_at,submissions)
      VALUES ($1,now(),1)
      ON CONFLICT (address_key) DO UPDATE SET
        submissions=CASE WHEN l.started_at <= now()-interval '10 minutes' THEN 1 ELSE l.submissions+1 END,
        started_at=CASE WHEN l.started_at <= now()-interval '10 minutes' THEN now() ELSE l.started_at END
      RETURNING submissions, ceil(extract(epoch FROM started_at+interval '10 minutes'-now())) AS wait
    `, [keyedHash('enroll:' + ipKey(req))]);
    const { submissions, wait } = result.rows[0];
    if (submissions > 10) {
      return res.set('Retry-After', String(wait)).status(429).json({
        error: 'Too many enrollment attempts on this network. Try again in ' + Math.ceil(wait / 60) + ' min.',
      });
    }
    if (submissions === 1) await db.query("DELETE FROM enrollment_limits WHERE started_at < now()-interval '10 minutes'");
    next();
  } catch (err) { next(err); }
}

module.exports = { issueForm, checkForm, limitEnrollment };
