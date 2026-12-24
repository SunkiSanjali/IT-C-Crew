import { Router } from 'express';
import { deletePhoto, createPhoto, listPhotos, servePhoto } from '../controllers/galleryController.js';
import { authenticate, requireRole } from '../middleware/authenticate.js';
import { uploadGalleryPhoto } from '../middleware/uploadGalleryPhoto.js';

const router = Router();

router.use(authenticate);
router.get('/', listPhotos);
router.post('/', uploadGalleryPhoto, createPhoto);
router.get('/:id/file', servePhoto);
router.delete('/:id', requireRole('admin'), deletePhoto);

export default router;
