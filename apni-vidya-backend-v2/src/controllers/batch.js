const db = require('../config/db');
const fields = 'id, institute_id, name, description, start_date, end_date, is_active, capacity, teacher_id, payment_status, valid_until, created_at, updated_at, deferred_capacity';
const batchFields = fields.split(', ').map(name => 'b.'+name).join(', ');
const { hasInstituteAccess } = require('../utils/access');
const { sendBatchSubscriptionReceipt } = require('../services/email');

async function create(req, res, next) {
  try {
    const { institute_id, name, description, start_date, end_date, capacity, teacher_id } = req.body;

    if (!institute_id || !name) {
      return res.status(400).json({ error: 'institute_id and name are required' });
    }

    // Verify ownership
    const inst = await db.query(
      'SELECT id FROM institutes WHERE id = $1 AND admin_id = $2',
      [institute_id, req.user.id]
    );
    if (inst.rows.length === 0) {
      return res.status(403).json({ error: 'Not authorized for this institute' });
    }

    if(teacher_id&&!(await db.query('SELECT id FROM teachers WHERE id=$1 AND institute_id=$2',[teacher_id,institute_id])).rowCount)return res.status(403).json({error:'Invalid teacher'})
    const result = await db.query(
      `INSERT INTO batches (institute_id, name, description, start_date, end_date, capacity, payment_status, teacher_id)
       VALUES ($1, $2, $3, $4, $5, $6, 'active', $7)
       RETURNING ${fields}`,
      [
        institute_id, name, description || null, start_date || null, end_date || null,
        capacity || null, teacher_id || null
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    next(err);
  }
}

async function listMine(req, res, next) {
  try {
    const { getStudentForUser, getStudentsForParent } = require('../utils/access');

    if (req.user.role === 'student') {
      const student = await getStudentForUser(req.user.id);
      if (!student || !student.batch_id) {
        return res.json([]);
      }

      const result = await db.query(
        `SELECT ${batchFields},
                i.name as institute_name,
                (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id) as student_count
         FROM batches b
         JOIN institutes i ON b.institute_id = i.id
         WHERE b.id = $1 AND b.is_active = true`,
        [student.batch_id]
      );

      if (result.rows.length === 0) {
        return res.json([]);
      }

      return res.json(result.rows);
    } else if (req.user.role === 'parent') {
      const kids = await getStudentsForParent(req.user.id);
      if (!kids || kids.length === 0) return res.json([]);

      const batchIds = kids.map(k => k.batch_id).filter(Boolean);
      if (batchIds.length === 0) return res.json([]);

      const result = await db.query(
        `SELECT ${batchFields},
                i.name as institute_name,
                (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id) as student_count
         FROM batches b
         JOIN institutes i ON b.institute_id = i.id
         WHERE b.id = ANY($1::uuid[]) AND b.is_active = true`,
        [batchIds]
      );
      return res.json(result.rows);
    } else if (req.user.role === 'teacher') {
      const t = await db.query('SELECT id, institute_id FROM teachers WHERE user_id = $1 AND ($2::uuid IS NULL OR institute_id=$2)', [req.user.id,req.user.institute_id||null]);
      if (t.rows.length === 0) return res.json([]);
      const teacherId = t.rows[0].id;
      const instId = t.rows[0].institute_id;
      const result = await db.query(
        `SELECT DISTINCT ${batchFields},
                (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id) as student_count,
                u.full_name as assigned_teacher_name
         FROM batches b
         LEFT JOIN batch_faculty ts ON ts.batch_id = b.id AND ts.teacher_id = $1
         LEFT JOIN teachers t2 ON b.teacher_id = t2.id
         LEFT JOIN users u ON t2.user_id = u.id
         WHERE b.institute_id = $2 AND b.is_active = true
           AND (b.teacher_id = $1 OR ts.teacher_id = $1)
         ORDER BY b.created_at DESC`,
        [teacherId, instId]
      );
      return res.json(result.rows);
    } else if (req.user.role === 'institute_admin') {
      const inst = await db.query('SELECT id FROM institutes WHERE admin_id = $1 AND ($2::uuid IS NULL OR id=$2)', [req.user.id,req.user.institute_id||null]);
      if (inst.rows.length === 0) return res.json([]);
      const instId = inst.rows[0].id;
      const result = await db.query(
        `SELECT ${batchFields}, (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id) as student_count
         FROM batches b
         WHERE b.institute_id = $1 AND b.is_active = true
         ORDER BY b.created_at DESC`,
        [instId]
      );
      return res.json(result.rows);
    }

    res.json([]);
  } catch (err) {
    next(err);
  }
}

async function list(req, res, next) {
  try {
    const { institute_id } = req.params;

    if (!(await hasInstituteAccess(req.user, institute_id))) {
      return res.status(403).json({ error: 'Not authorized for this institute' });
    }

    const result = await db.query(
      `SELECT ${batchFields},
              (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id) as student_count,
              u.full_name as assigned_teacher_name
       FROM batches b
       LEFT JOIN teachers t ON b.teacher_id = t.id
       LEFT JOIN users u ON t.user_id = u.id
       WHERE b.institute_id = $1 AND b.is_active = true
         AND ($2::uuid IS NULL OR EXISTS(SELECT FROM teachers f WHERE f.institute_id=b.institute_id AND f.user_id=$2
         AND (b.teacher_id=f.id OR EXISTS(SELECT FROM batch_faculty a WHERE a.teacher_id=f.id AND a.batch_id=b.id))))
       ORDER BY b.created_at DESC`,
      [institute_id,req.user.role==='teacher'?req.user.id:null]
    );

    res.json(result.rows);
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const { id } = req.params;
    const { name, description, start_date, end_date, is_active, teacher_id } = req.body;

    const batchRes = await db.query(
      `SELECT b.* FROM batches b
       JOIN institutes i ON b.institute_id = i.id
       WHERE b.id = $1 AND i.admin_id = $2`,
      [id, req.user.id]
    );
    if (batchRes.rows.length === 0) {
      return res.status(404).json({ error: 'Batch not found or not authorized' });
    }

    const current = batchRes.rows[0];

    // Prevent activating an unpaid batch
    if (is_active === true && current.payment_status === 'pending') {
      return res.status(403).json({ error: 'Cannot activate an unpaid batch. Please complete the payment first.' });
    }

    const newName = (name !== undefined && name !== null && name.trim()) ? name.trim() : current.name;
    const newDescription = description !== undefined ? (description ? description.trim() : null) : current.description;
    const newStartDate = start_date !== undefined ? (start_date ? start_date : null) : current.start_date;
    const newEndDate = end_date !== undefined ? (end_date ? end_date : null) : current.end_date;
    const newIsActive = is_active !== undefined && is_active !== null ? Boolean(is_active) : current.is_active;
    if(teacher_id && !(await db.query('SELECT id FROM teachers WHERE id=$1 AND institute_id=$2',[teacher_id,current.institute_id])).rowCount)return res.status(403).json({error:'Invalid teacher'})
    const newTeacherId = teacher_id !== undefined ? (teacher_id || null) : current.teacher_id;

    const additional = req.body.additional_teachers;
    if (additional !== undefined) {
      if (!Array.isArray(additional) || additional.some(id => typeof id!=='string' || !require('zod').z.string().uuid().safeParse(id).success))
        return res.status(400).json({error:'Invalid additional teachers'});
      const count = await db.query('SELECT id FROM teachers WHERE institute_id=$1 AND id=ANY($2::uuid[])',[current.institute_id,additional]);
      if(count.rowCount!==new Set(additional).size)return res.status(403).json({error:'Invalid teacher'});
    }
    // Change primary and additional access atomically. Omitted lists preserve current assignments.
    const result = await db.query(
      `WITH changed AS (UPDATE batches
       SET name = $1,
           description = $2,
           start_date = $3,
           end_date = $4,
           is_active = $5,
           teacher_id = $6,
           updated_at = now()
       WHERE id = $7
       RETURNING ${fields}),
       revoked AS (
         DELETE FROM batch_faculty a USING changed b
         WHERE a.batch_id=b.id AND $8::uuid[] IS NOT NULL
           AND (a.teacher_id=b.teacher_id OR NOT (a.teacher_id=ANY($8::uuid[])))
       ), assigned AS (
         INSERT INTO batch_faculty(batch_id,teacher_id)
         SELECT b.id,t.id FROM changed b JOIN teachers t ON t.institute_id=b.institute_id
         WHERE t.id=ANY($8::uuid[]) AND t.id IS DISTINCT FROM b.teacher_id
         ON CONFLICT DO NOTHING
       ) SELECT * FROM changed`,
      [newName,newDescription,newStartDate,newEndDate,newIsActive,newTeacherId,id,additional??null]
    );

    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
}

// Delete or Archive a batch.
async function remove(req, res, next) {
  try {
    const { id } = req.params;
    const { permanent } = req.query;

    const batch = await db.query(
      `SELECT b.id, b.institute_id, b.name FROM batches b
       JOIN institutes i ON b.institute_id = i.id
       WHERE b.id = $1 AND i.admin_id = $2`,
      [id, req.user.id]
    );
    if (batch.rows.length === 0) {
      return res.status(404).json({ error: 'Batch not found or not authorized' });
    }

    if (permanent === 'true' || permanent === '1') {
      // Unlink students from this batch to preserve student records
      await db.query('UPDATE students SET batch_id = NULL WHERE batch_id = $1', [id]);
      await db.query('DELETE FROM batches WHERE id = $1', [id]);
      return res.json({ message: 'Batch permanently deleted', id });
    }

    const result = await db.query(
      `UPDATE batches SET is_active = false, updated_at = now() WHERE id = $1 RETURNING ${fields}`,
      [id]
    );
    res.json({ message: 'Batch archived', batch: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// Permanent hard delete endpoint
async function permanentRemove(req, res, next) {
  try {
    const { id } = req.params;
    const batch = await db.query(
      `SELECT b.id, b.institute_id, b.name FROM batches b
       JOIN institutes i ON b.institute_id = i.id
       WHERE b.id = $1 AND i.admin_id = $2`,
      [id, req.user.id]
    );
    if (batch.rows.length === 0) {
      return res.status(404).json({ error: 'Batch not found or not authorized' });
    }

    // Unlink students from this batch before deleting
    await db.query('UPDATE students SET batch_id = NULL WHERE batch_id = $1', [id]);
    await db.query('DELETE FROM batches WHERE id = $1', [id]);
    res.json({ message: 'Batch permanently deleted', id });
  } catch (err) {
    next(err);
  }
}

// List all batches including archived for the institute.
async function listAll(req, res, next) {
  try {
    const { institute_id } = req.params;
    if (!(await hasInstituteAccess(req.user, institute_id))) {
      return res.status(403).json({ error: 'Not authorized for this institute' });
    }
    const result = await db.query(
      `SELECT ${batchFields},
              (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id) as student_count
       FROM batches b
       WHERE b.institute_id = $1
       ORDER BY b.is_active DESC, b.created_at DESC`,
      [institute_id]
    );
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
}

// Batch details with stats.
async function getDetails(req, res, next) {
  try {
    const { id } = req.params;
    const batch = await db.query(
      `SELECT ${batchFields},
              (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id) AS student_count,
              u.full_name AS assigned_teacher_name,
              t.subject AS assigned_teacher_subject
       FROM batches b
       LEFT JOIN teachers t ON b.teacher_id = t.id
       LEFT JOIN users u ON t.user_id = u.id
       WHERE b.id = $1`,
      [id]
    );
    if (batch.rows.length === 0) return res.status(404).json({ error: 'Batch not found' });
    if (!['teacher','institute_admin'].includes(req.user.role)||!(await require('../utils/access').hasBatchAccess(req.user,id))) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const b = batch.rows[0];

    const faculty = await db.query(
      `SELECT t.id,u.full_name,t.subject FROM batch_faculty a JOIN teachers t ON t.id=a.teacher_id
       JOIN users u ON u.id=t.user_id WHERE a.batch_id=$1 AND t.institute_id=$2`,[id,b.institute_id]);
    // Upcoming tests
    const tests = await db.query(
      `SELECT COUNT(*) FILTER (WHERE status = 'active' AND exam_type='online' AND (end_date IS NULL OR end_date>=now())) AS active_tests,
              COUNT(*) FILTER (WHERE status = 'completed' OR end_date<now()) AS completed_tests
       FROM tests WHERE batch_id = $1`, [id]
    );

    // Top performers
    const topPerformers = await db.query(
      `SELECT u.full_name,
              ROUND(AVG(100.0 * ts.score / NULLIF(ts.max_marks,0)), 1) AS avg_pct,
              COUNT(ts.id) AS tests_taken
       FROM students s JOIN users u ON s.user_id = u.id
       LEFT JOIN test_submissions ts ON ts.student_id = s.id
       WHERE s.batch_id = $1 AND ts.id IS NOT NULL
       GROUP BY s.id, u.full_name
       ORDER BY avg_pct DESC NULLS LAST LIMIT 5`, [id]
    );

    res.json({
      ...b,
      test_stats: tests.rows[0] || {},
      top_performers: topPerformers.rows,
      additional_teachers: faculty.rows.map(t=>t.id),
      teachers: faculty.rows,
    });
  } catch (err) {
    next(err);
  }
}

const pay = require('../config/payments');
const { verifyPaymentSignature } = require('../utils/payments');

async function createSubscriptionOrder(req, res, next) {
  try {
    const { id } = req.params;
    const { type, additional_capacity } = req.body; // 'creation', 'upgrade', 'renewal'

    const batchRes = await db.query(
      `SELECT b.* FROM batches b
       JOIN institutes i ON b.institute_id = i.id
       WHERE b.id = $1 AND i.admin_id = $2`,
      [id, req.user.id]
    );
    if (batchRes.rows.length === 0) {
      return res.status(404).json({ error: 'Batch not found or not authorized' });
    }
    const batch = batchRes.rows[0];

    let orderCapacity = 0;
    if (type === 'creation') {
      orderCapacity = batch.capacity || 0;
    } else if (type === 'renewal') {
      orderCapacity = (batch.capacity || 0) - (batch.deferred_capacity || 0);
    } else if (type === 'upgrade') {
      orderCapacity = additional_capacity || 0;
    }

    if (orderCapacity <= 0) {
      return res.status(400).json({ error: 'Invalid capacity for payment' });
    }

    const amount = orderCapacity * 80 * 100; // 80 INR per student in paise

    if (!pay.isConfigured()) return res.status(503).json({ error: 'Online payments are not configured' });

    const order = await pay.getClient().orders.create({
      amount,
      currency: 'INR',
      receipt: `bsub_${batch.id.split('-')[0]}_${Date.now()}`.slice(0, 40),
      notes: { batch_id: batch.id, type },
    });

    await db.query(
      `INSERT INTO batch_payments (institute_id, batch_id, razorpay_order_id, amount, currency, status, type, additional_capacity, created_by)
       VALUES ($1, $2, $3, $4, 'INR', 'created', $5, $6, $7)`,
      [batch.institute_id, batch.id, order.id, order.amount, type, type === 'upgrade' ? additional_capacity : 0, req.user.id]
    );

    res.json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      key_id: pay.keyId()
    });
  } catch (err) {
    next(err);
  }
}

async function verifySubscription(req, res, next) {
  const client = await db.getClient();
  try {
    const { id } = req.params;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!verifyPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature, pay.keySecret())) {
      return res.status(400).json({ error: 'Payment verification failed' });
    }

    await client.query('BEGIN');

    // Lock payment record
    const pRes = await client.query('SELECT * FROM batch_payments WHERE razorpay_order_id = $1 FOR UPDATE', [razorpay_order_id]);
    if (pRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Order not found' });
    }
    const payment = pRes.rows[0];
    if (payment.status === 'paid') {
      await client.query('COMMIT');
      return res.json({ status: 'paid', already: true });
    }

    // Lock batch record
    const bRes = await client.query('SELECT * FROM batches WHERE id = $1 FOR UPDATE', [payment.batch_id]);
    if (bRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Batch not found' });
    }
    const batch = bRes.rows[0];

    // Update payment record
    await client.query(
      "UPDATE batch_payments SET status = 'paid', razorpay_payment_id = $1, updated_at = now() WHERE id = $2",
      [razorpay_payment_id, payment.id]
    );

    // Apply batch update logic based on type
    let newCapacity = batch.capacity;
    let newValidUntil = batch.valid_until;
    let newPaymentStatus = 'active';
    let newDeferredCapacity = batch.deferred_capacity || 0;

    const now = new Date();

    if (payment.type === 'creation') {
      newValidUntil = new Date();
      newValidUntil.setMonth(newValidUntil.getMonth() + 1);
      newDeferredCapacity = 0;
    } else if (payment.type === 'upgrade') {
      newCapacity = (batch.capacity || 0) + payment.additional_capacity;
      newDeferredCapacity = newDeferredCapacity + payment.additional_capacity;
    } else if (payment.type === 'renewal') {
      if (!newValidUntil || newValidUntil < now) {
        newValidUntil = new Date();
      }
      newValidUntil.setMonth(newValidUntil.getMonth() + 1);
      newDeferredCapacity = 0;
    }

    await client.query(
      `UPDATE batches
       SET capacity = $1, valid_until = $2, payment_status = $3, deferred_capacity = $4, updated_at = now()
       WHERE id = $5`,
      [newCapacity, newValidUntil, newPaymentStatus, newDeferredCapacity, batch.id]
    );

    await client.query('COMMIT');

    // Fetch institute and admin email to send the receipt
    try {
      const instRes = await db.query(
        `SELECT i.name as institute_name, u.email as admin_email
         FROM institutes i
         JOIN users u ON i.admin_id = u.id
         WHERE i.id = $1`,
         [batch.institute_id]
      );
      if (instRes.rows.length > 0) {
        const instInfo = instRes.rows[0];
        let billedCapacity = 0;
        if (payment.type === 'creation') billedCapacity = batch.capacity || 0;
        else if (payment.type === 'upgrade') billedCapacity = payment.additional_capacity || 0;
        else if (payment.type === 'renewal') billedCapacity = (batch.capacity || 0) - (batch.deferred_capacity || 0);

        await sendBatchSubscriptionReceipt({
          to: instInfo.admin_email,
          instituteName: instInfo.institute_name,
          batchName: batch.name,
          type: payment.type,
          amount: payment.amount,
          transactionId: razorpay_payment_id,
          date: new Date().toLocaleDateString(),
          capacity: billedCapacity
        });
      }
    } catch (emailErr) {
      console.error('[email] Failed to send receipt during verifySubscription:', emailErr.message);
    }

    res.json({ status: 'paid' });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

module.exports = { create, list, listMine, listAll, update, remove, permanentRemove, getDetails, createSubscriptionOrder, verifySubscription };
