import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

export const galleryDirectory = resolve(process.cwd(), process.env.GALLERY_UPLOAD_DIR || 'storage/gallery');
mkdirSync(galleryDirectory, { recursive: true });

export const galleryFileTypes = {
  '.jpg': { mime: 'image/jpeg' },
  '.jpeg': { mime: 'image/jpeg' },
  '.png': { mime: 'image/png' },
  '.gif': { mime: 'image/gif' },
  '.webp': { mime: 'image/webp' },
};
