import { Router } from 'express';
import {
  bookmarkResource,
  createResource,
  deleteResource,
  downloadResource,
  listResources,
  listSubjects,
  removeBookmark,
} from '../controllers/studyHubController.js';
import { authenticate, requireRole } from '../middleware/authenticate.js';
import { uploadStudyResource } from '../middleware/uploadStudyResource.js';

const router = Router();

router.use(authenticate);
router.get('/subjects', listSubjects);
router.get('/resources', listResources);
router.post('/resources', requireRole('student'), uploadStudyResource, createResource);
router.get('/resources/:id/download', downloadResource);
router.delete('/resources/:id', requireRole('admin'), deleteResource);
router.put('/resources/:id/bookmark', bookmarkResource);
router.delete('/resources/:id/bookmark', removeBookmark);

export default router;
