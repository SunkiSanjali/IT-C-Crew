import { Router } from 'express';
import {
  createDiscussionPost,
  createDiscussionReply,
  deleteDiscussionPost,
  listDiscussionPosts,
  setDiscussionReaction,
} from '../controllers/discussionController.js';
import { authenticate, requireRole } from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate);
router.get('/', listDiscussionPosts);
router.post('/', createDiscussionPost);
router.post('/:id/replies', createDiscussionReply);
router.put('/:id/reaction', setDiscussionReaction);
router.delete('/:id', requireRole('admin'), deleteDiscussionPost);

export default router;
