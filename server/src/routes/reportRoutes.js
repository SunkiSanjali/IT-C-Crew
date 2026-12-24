import { Router } from 'express';
import { createContentReport } from '../controllers/reportController.js';
import { authenticate } from '../middleware/authenticate.js';

const router = Router();

router.post('/', authenticate, createContentReport);

export default router;
