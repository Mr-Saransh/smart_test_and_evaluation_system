const db = require('../config/db');
const { hasInstituteAccess } = require('../utils/access');
const { dispatch } = require('../services/notifications');

const VALID_CHANNELS = ['sms', 'whatsapp'];

function pickChannel(body) {
  const c = (body.channel || 'whatsapp').toLowerCase();
  return VALID_CHANNELS.includes(c) ? c : 'whatsapp';
}

async function sendCustom(req, res, next) {
  try {
    const { institute_id, batch_id, message, audience } = req.body;
    if (!institute_id || !message) {
      return res.status(400).json({ error: 'institute_id and message are required' });
    }
    if (!(await hasInstituteAccess(req.user, institute_id))) {
      return res.status(403).json({ error: 'Not authorized' });
    }
    if (req.user.role === 'teacher' && (!batch_id || !await require('../utils/access').hasBatchAccess(req.user,batch_id))) return res.status(403).json({error:'Choose an assigned batch'});
    const channel = pickChannel(req.body);
    const aud = ['students', 'parents', 'all'].includes(audience) ? audience : 'all';

    const studentsRes = await db.query(
      batch_id
        ? `SELECT u.phone AS student_phone, s.user_id AS student_user_id, p.phone AS parent_phone, p.id AS parent_user_id
           FROM students s JOIN users u ON s.user_id = u.id LEFT JOIN users p ON s.parent_user_id = p.id
           WHERE s.institute_id = $1 AND s.batch_id = $2`
        : `SELECT u.phone AS student_phone, s.user_id AS student_user_id, p.phone AS parent_phone, p.id AS parent_user_id
           FROM students s JOIN users u ON s.user_id = u.id LEFT JOIN users p ON s.parent_user_id = p.id
           WHERE s.institute_id = $1`,
      batch_id ? [institute_id, batch_id] : [institute_id]
    );

    const recipients = [];
    for (const row of studentsRes.rows) {
      if ((aud === 'all' || aud === 'students') && row.student_phone) {
        recipients.push({ phone: row.student_phone, user_id: row.student_user_id, body: message });
      }
      if ((aud === 'all' || aud === 'parents') && row.parent_phone) {
        recipients.push({ phone: row.parent_phone, user_id: row.parent_user_id, body: message });
      }
    }

    if (recipients.length === 0) {
      return res.json({ message: 'No recipients matched.', total: 0, sent: 0, failed: 0, results: [] });
    }
    const summary = await dispatch({
      instituteId: institute_id, channel, category: 'custom', recipients, createdBy: req.user.id,
    });
    res.json(summary);
  } catch (err) { next(err); }
}

// GET /api/notifications/:institute_id — recent dispatch log.
async function list(req, res, next) {
  try {
    const { institute_id } = req.params;
    if (!(await hasInstituteAccess(req.user, institute_id))) {
      return res.status(403).json({ error: 'Not authorized' });
    }
    const result = await db.query(
      `SELECT id, channel, category, recipient_phone, body, status, provider, error, created_at, sent_at
       FROM notifications WHERE institute_id = $1 AND category IN ('custom','result_announcement','parent_report') ORDER BY created_at DESC LIMIT 200`,
      [institute_id]
    );
    res.json(result.rows);
  } catch (err) { next(err); }
}

module.exports = { sendCustom, list };
