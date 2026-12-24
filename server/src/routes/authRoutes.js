import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { currentUser, googleLogin, login, logout, register } from '../controllers/authController.js';
import { authenticate } from '../middleware/authenticate.js';
import { trustedOrigin } from '../middleware/trustedOrigin.js';

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
});
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many registration attempts. Try again later.' },
});

router.post('/register', trustedOrigin, registrationLimiter, register);
router.post('/login', trustedOrigin, loginLimiter, login);
router.post('/google', trustedOrigin, loginLimiter, googleLogin);
router.post('/logout', trustedOrigin, logout);
router.get('/me', authenticate, currentUser);

export default router;
