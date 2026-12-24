import { Router } from 'express';
import { getAdminContent, getAdminSummary, listAdminUsers, setUserApproval } from '../controllers/adminController.js';
import { listContentReports, reviewContentReport } from '../controllers/reportController.js';
import { authenticate, requireRole } from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate, requireRole('admin'));
router.get('/summary', getAdminSummary);
router.get('/users', listAdminUsers);
router.patch('/users/:id/approval', setUserApproval);
router.get('/content', getAdminContent);
router.get('/reports', listContentReports);
router.patch('/reports/:id', reviewContentReport);

export default router;
