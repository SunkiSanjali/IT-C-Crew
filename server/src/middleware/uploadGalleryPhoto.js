import { randomUUID } from 'node:crypto';
import multer from 'multer';
import { extname } from 'node:path';
import { galleryDirectory, galleryFileTypes } from '../config/galleryFiles.js';

const storage = multer.diskStorage({
  destination: (_request, _file, callback) => callback(null, galleryDirectory),
  filename: (_request, file, callback) => callback(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
});

function fileFilter(_request, file, callback) {
  const type = galleryFileTypes[extname(file.originalname).toLowerCase()];
  if (!type || type.mime !== file.mimetype) {
    const error = new Error('Choose a JPEG, PNG, GIF, or WebP photo.');
    error.status = 400;
    return callback(error);
  }
  return callback(null, true);
}

export const uploadGalleryPhoto = multer({
  storage,
  fileFilter,
  limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 2, fieldSize: 8 * 1024 },
}).single('photo');
