const { z } = require('zod');
const { phone } = require('./auth');

// Public enrollment form (unauthenticated — the most exposed endpoint, so it
// gets the strictest shape).
const enrollmentSchema = z.object({
  student_name: z.string().trim().min(2, 'Student name is required').max(120),
  student_phone: phone.transform(value => value.slice(-10)),
  website: z.literal('', { error: 'Leave the website field empty.' }).optional(),
  consent: z.literal(true, { error: 'Confirm consent to submit this enrollment request.' }),
  form_token: z.string().min(1).max(1024),
  parent_name: z.string().trim().max(120).optional().or(z.literal('')),
  parent_phone: phone.transform(value => value.slice(-10)).optional().or(z.literal('')),
  batch_id: z.string().uuid('Invalid batch').optional().or(z.literal('')).or(z.null()),
});

module.exports = { enrollmentSchema };
