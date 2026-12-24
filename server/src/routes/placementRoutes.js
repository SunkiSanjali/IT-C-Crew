import { Router } from 'express';
import {
  createPlacementResource,
  deletePlacementResource,
  listPlacementResources,
  updatePlacementResource,
} from '../controllers/placementController.js';
import { authenticate, requireRole } from '../middleware/authenticate.js';

const router = Router();

router.use(authenticate);
router.get('/', listPlacementResources);
router.post('/', requireRole('admin'), createPlacementResource);
router.put('/:id', requireRole('admin'), updatePlacementResource);
router.delete('/:id', requireRole('admin'), deletePlacementResource);

export default router;
