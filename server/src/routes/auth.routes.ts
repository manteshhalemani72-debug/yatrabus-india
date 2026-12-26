import { Router } from 'express';
import {
  changePassword,
  changePasswordSchema,
  forgotPassword,
  forgotPasswordSchema,
  getMe,
  login,
  loginSchema,
  register,
  registerSchema,
  resetPassword,
  resetPasswordSchema,
  updateProfile,
  updateProfileSchema,
} from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';
import { validate } from '../middleware/validate';

const router = Router();

router.post('/register', authLimiter, validate({ body: registerSchema }), register);
router.post('/login', authLimiter, validate({ body: loginSchema }), login);
router.post('/forgot-password', authLimiter, validate({ body: forgotPasswordSchema }), forgotPassword);
router.post('/reset-password', authLimiter, validate({ body: resetPasswordSchema }), resetPassword);
router.get('/me', requireAuth, getMe);
router.patch('/profile', requireAuth, validate({ body: updateProfileSchema }), updateProfile);
router.patch(
  '/password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  changePassword
);

export default router;
