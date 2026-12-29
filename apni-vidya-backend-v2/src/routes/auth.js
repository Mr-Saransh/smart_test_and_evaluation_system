const express = require('express');
const router = express.Router();
const auth = require('../controllers/auth');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { signupSchema, loginSchema, changePasswordSchema, forgotSchema, resetSchema } = require('../schemas/auth');

const { z } = require('zod');
const { authorize } = require('../middleware/auth');
const { issue } = require('../services/identity');
const { rateLimit } = require('express-rate-limit');
const id = z.object({
  public_id: z.string().trim().regex(/^\d{6}$/, 'Enter your six-digit user ID'),
  institute_code: z.string().trim().regex(/^AVB\d{3,19}$/i, 'Enter your institute code'),
});
const otp = z.string().trim().regex(/^\d{6}$/, 'Enter the six-digit email code');
const login = z.union([
  id.extend({ password: z.string().min(1).max(128) }).strict(),
  id.extend({ otp }).strict(),
  loginSchema.strict(),
]);
const codeRequests = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20,
  message: { error: 'Wait before requesting more codes.' },
});

router.post('/import-accounts', authenticate, authorize('institute_admin','super_admin'), require('../controllers/accountImport'));
router.post('/signup', validate(signupSchema), auth.signup);
router.post('/verify-email', authenticate, validate(z.object({ otp: otp.optional() })), issue);
router.post('/login/otp', codeRequests, validate(id), issue);
router.post('/login', validate(login), auth.login);
router.post('/forgot', codeRequests, validate(forgotSchema), auth.forgotPassword);
router.post('/reset', validate(resetSchema), auth.resetPassword);
router.get('/me', authenticate, auth.me);
router.post('/change-password', authenticate, validate(changePasswordSchema), auth.changePassword);

module.exports = router;
