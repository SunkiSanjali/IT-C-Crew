import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { allowedFileTypes, uploadDirectory } from '../config/studyFiles.js';

const storage = multer.diskStorage({
  destination: (_request, _file, callback) => callback(null, uploadDirectory),
  filename: (_request, file, callback) => {
    const extension = extname(file.originalname).toLowerCase();
    callback(null, `${randomUUID()}${extension}`);
  },
});

function fileFilter(_request, file, callback) {
  const extension = extname(file.originalname).toLowerCase();
  const allowed = allowedFileTypes[extension];
  if (!allowed || allowed.mime !== file.mimetype) {
    const error = new Error('Choose a PDF, DOCX, PPTX, JPEG, PNG, GIF, or WebP file.');
    error.status = 400;
    return callback(error);
  }
  return callback(null, true);
}

export const uploadStudyResource = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 20 * 1024 * 1024,
    files: 1,
    fields: 3,
    fieldSize: 16 * 1024,
  },
}).single('file');
