import { Router } from 'express';
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from '../controllers/announcementController.js';
import { authenticate, requireRole } from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate);
router.get('/', listAnnouncements);
router.post('/', requireRole('admin'), createAnnouncement);
router.put('/:id', requireRole('admin'), updateAnnouncement);
router.delete('/:id', requireRole('admin'), deleteAnnouncement);

export default router;
