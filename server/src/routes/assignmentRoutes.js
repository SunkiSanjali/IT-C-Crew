import { Router } from 'express';
import {
  createAssignment,
  deleteAssignment,
  listAssignmentSubjects,
  listAssignments,
  setAssignmentCompletion,
  updateAssignment,
} from '../controllers/assignmentController.js';
import { authenticate, requireRole } from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate);
router.get('/subjects', listAssignmentSubjects);
router.get('/', listAssignments);
router.post('/', requireRole('admin'), createAssignment);
router.put('/:id', requireRole('admin'), updateAssignment);
router.delete('/:id', requireRole('admin'), deleteAssignment);
router.put('/:id/completion', setAssignmentCompletion);

export default router;
