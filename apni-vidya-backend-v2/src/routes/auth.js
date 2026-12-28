const express = require('express');
const router = express.Router();
const auth = require('../controllers/auth');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { signupSchema, loginSchema, changePasswordSchema, forgotSchema, resetSchema } = require('../schemas/auth');

router.post('/import-accounts',authenticate,require('../middleware/auth').authorize('institute_admin','super_admin'),require('../controllers/accountImport'))
router.post('/signup', validate(signupSchema), auth.signup);
const {z}=require('zod')
const id=z.object({public_id:z.string().regex(/^\d{6}$/),institute_code:z.string().trim().regex(/^AVB\d{3,19}$/i)})
router.post('/verify-email',authenticate,validate(z.object({otp:z.string().regex(/^\d{6}$/).optional()})),require('../services/identity').issue)
router.post('/login/otp',require('express-rate-limit')({windowMs:900000,max:20,message:{error:'Wait before requesting more codes.'}}),validate(id),require('../services/identity').issue)
router.post('/login',validate(z.union([id.extend({password:z.string().min(1).max(128)}),id.extend({otp:z.string().regex(/^\d{6}$/)}),loginSchema])),auth.login);
router.post('/forgot', validate(forgotSchema), auth.forgotPassword);
router.post('/reset', validate(resetSchema), auth.resetPassword);
router.get('/me', authenticate, auth.me);
router.post('/change-password', authenticate, validate(changePasswordSchema), auth.changePassword);

module.exports = router;
