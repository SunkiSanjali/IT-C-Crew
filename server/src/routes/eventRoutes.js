import { Router } from 'express';
import {
  castPollVote,
  createEvent,
  createPoll,
  deleteEvent,
  deletePoll,
  listEvents,
  listPolls,
  setEventRegistration,
  updateEvent,
} from '../controllers/eventController.js';
import { authenticate, requireRole } from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate);
router.get('/', listEvents);
router.post('/', requireRole('admin'), createEvent);
router.put('/:id', requireRole('admin'), updateEvent);
router.delete('/:id', requireRole('admin'), deleteEvent);
router.put('/:id/registration', setEventRegistration);
router.get('/polls', listPolls);
router.post('/polls', requireRole('admin'), createPoll);
router.delete('/polls/:id', requireRole('admin'), deletePoll);
router.post('/polls/:id/votes', castPollVote);

export default router;
