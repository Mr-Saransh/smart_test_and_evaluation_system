const { z } = require('zod');

// Indian mobile numbers: 10 digits, optionally prefixed with +91 / 91 / 0.
const phone = z.string().trim().regex(/^(\+?91|0)?[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');
const password = z.string().min(6, 'Password must be at least 6 characters').max(128);

const email = z.string().trim().max(255).email('Enter a valid email').toLowerCase();
const signupSchema = z.object({
  consent: z.literal(true, { error: 'Review and accept the privacy notice and terms.' }),
  phone,
  password,
  full_name: z.string().trim().min(2, 'Full name is required').max(120),
  email,
  role: z.enum(['institute_admin', 'teacher']).optional(),
});

const loginSchema = z.object({
  phone: z.string().trim().max(255).optional(),
  email: z.string().trim().max(255).optional(),
  identifier: z.string().trim().max(255).optional(),
  password: z.string().min(1, 'Password is required').max(128),
}).refine(data => data.phone || data.email || data.identifier, {
  message: 'Enter a valid 10-digit mobile number or email address',
  path: ['phone'],
});

const changePasswordSchema = z.object({
  current_password: z.string().max(128).optional(),
  new_password: password,
});

const forgotSchema = z.object({ email });

const resetSchema = z.object({
  email,
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
  new_password: password,
});

module.exports = {
  signupSchema, loginSchema, changePasswordSchema, forgotSchema, resetSchema, phone, password,
};
