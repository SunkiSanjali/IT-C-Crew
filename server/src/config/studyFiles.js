import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

export const uploadDirectory = resolve(process.cwd(), process.env.UPLOAD_DIR || 'storage/study-hub');
mkdirSync(uploadDirectory, { recursive: true });

export const allowedFileTypes = {
  '.pdf': { type: 'pdf', mime: 'application/pdf' },
  '.docx': { type: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  '.pptx': { type: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  '.jpg': { type: 'image', mime: 'image/jpeg' },
  '.jpeg': { type: 'image', mime: 'image/jpeg' },
  '.png': { type: 'image', mime: 'image/png' },
  '.gif': { type: 'image', mime: 'image/gif' },
  '.webp': { type: 'image', mime: 'image/webp' },
};

export function getFileType(extension) {
  return allowedFileTypes[extension.toLowerCase()];
}
