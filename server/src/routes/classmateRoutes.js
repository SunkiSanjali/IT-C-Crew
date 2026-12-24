import { Router } from 'express';
import { getMyProfile, listClassmates, updateMyProfile } from '../controllers/classmateController.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate);
router.get('/', listClassmates);
router.get('/profile', getMyProfile);
router.put('/profile', updateMyProfile);

export default router;
