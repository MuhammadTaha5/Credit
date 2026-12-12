
import { Router } from 'express';

import {
  login,
  logout,
  getMe,
} from './auth.controller';

import { authenticate } from '../../middleware/auth.middleware';

const router = Router();

router.post('/login', login);
router.post('/logout', logout);
router.get('/me', authenticate, getMe);

export default router;
