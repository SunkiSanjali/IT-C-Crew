import { access, open, unlink } from 'node:fs/promises';
import { basename, extname, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import database from '../database/connection.js';
import { galleryDirectory, galleryFileTypes } from '../config/galleryFiles.js';

function parseId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function imageSignatureMatches(extension, bytes) {
  if (extension === '.jpg' || extension === '.jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (extension === '.png') {
    return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (extension === '.gif') {
    const header = bytes.subarray(0, 6).toString('ascii');
    return header === 'GIF87a' || header === 'GIF89a';
  }
  return extension === '.webp'
    && bytes.subarray(0, 4).toString('ascii') === 'RIFF'
    && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
}

async function validateImage(file) {
  const handle = await open(file.path, 'r');
  try {
    const bytes = Buffer.alloc(12);
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
    return imageSignatureMatches(extname(file.originalname).toLowerCase(), bytes.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

async function removeFile(filePath) {
  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function getPhoto(id) {
  const photo = database.prepare(`
    SELECT gallery_photos.id, gallery_photos.title, gallery_photos.caption,
      gallery_photos.original_name AS originalName,
      gallery_photos.mime_type AS mimeType,
      gallery_photos.size_bytes AS sizeBytes,
      gallery_photos.created_at AS createdAt,
      users.id AS uploaderId, users.full_name AS uploader
    FROM gallery_photos
    JOIN users ON users.id = gallery_photos.uploaded_by
    WHERE gallery_photos.id = ?
  `).get(id);
  return photo ? { ...photo, fileUrl: `/api/gallery/${photo.id}/file` } : null;
}

export async function listPhotos(_request, response) {
  const photos = database.prepare(`
    SELECT gallery_photos.id, gallery_photos.title, gallery_photos.caption,
      gallery_photos.original_name AS originalName,
      gallery_photos.mime_type AS mimeType,
      gallery_photos.size_bytes AS sizeBytes,
      gallery_photos.created_at AS createdAt,
      users.id AS uploaderId, users.full_name AS uploader
    FROM gallery_photos
    JOIN users ON users.id = gallery_photos.uploaded_by
    ORDER BY gallery_photos.created_at DESC, gallery_photos.id DESC
    LIMIT 200
  `).all();
  return response.json({ photos: photos.map((photo) => ({ ...photo, fileUrl: `/api/gallery/${photo.id}/file` })) });
}

export async function createPhoto(request, response) {
  if (!request.file) {
    return response.status(400).json({ error: 'Choose a photo to upload.', fields: { photo: 'A photo is required.' } });
  }
  const title = typeof request.body.title === 'string' ? request.body.title.trim() : '';
  const caption = typeof request.body.caption === 'string' ? request.body.caption.trim() : '';
  const fields = {};
  if (title.length < 2 || title.length > 120) fields.title = 'Enter a title between 2 and 120 characters.';
  if (caption.length > 500) fields.caption = 'Captions must be no longer than 500 characters.';
  if (Object.keys(fields).length) {
    await removeFile(request.file.path);
    return response.status(400).json({ error: 'Please correct the photo details.', fields });
  }

  const extension = extname(request.file.originalname).toLowerCase();
  const fileType = galleryFileTypes[extension];
  if (!fileType || !(await validateImage(request.file))) {
    await removeFile(request.file.path);
    return response.status(400).json({ error: 'The photo contents do not match the selected image type.' });
  }

  let result;
  try {
    result = database.prepare(`
      INSERT INTO gallery_photos (title, caption, original_name, stored_name, mime_type, size_bytes, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      title,
      caption,
      basename(request.file.originalname.replace(/\\/g, '/')),
      request.file.filename || `${randomUUID()}${extension}`,
      fileType.mime,
      request.file.size,
      request.user.id,
    );
  } catch (error) {
    await removeFile(request.file.path);
    throw error;
  }
  return response.status(201).json({ photo: getPhoto(Number(result.lastInsertRowid)) });
}

export async function servePhoto(request, response, next) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Photo id is invalid.' });
  const photo = database.prepare('SELECT stored_name AS storedName, mime_type AS mimeType FROM gallery_photos WHERE id = ?').get(id);
  if (!photo) return response.status(404).json({ error: 'Photo was not found.' });

  const filePath = resolve(galleryDirectory, photo.storedName);
  if (!filePath.startsWith(`${galleryDirectory}${sep}`)) {
    return response.status(404).json({ error: 'Photo file was not found.' });
  }
  try {
    await access(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') return response.status(404).json({ error: 'Photo file was not found.' });
    throw error;
  }
  response.set('X-Content-Type-Options', 'nosniff');
  return response.type(photo.mimeType).sendFile(filePath, (error) => {
    if (error) next(error);
  });
}

export async function removePhotoById(id, reviewerId) {
  const photo = database.prepare('SELECT stored_name AS storedName FROM gallery_photos WHERE id = ?').get(id);
  if (!photo) return false;
  const filePath = resolve(galleryDirectory, photo.storedName);
  if (!filePath.startsWith(`${galleryDirectory}${sep}`)) throw new Error('Stored gallery path is outside the configured upload directory.');

  const remove = database.transaction(() => {
    database.prepare('DELETE FROM gallery_photos WHERE id = ?').run(id);
    database.prepare(`
      UPDATE content_reports
      SET status = 'removed', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
      WHERE target_type = 'gallery_photo' AND target_id = ? AND status = 'open'
    `).run(reviewerId, id);
  });
  remove();
  await removeFile(filePath);
  return true;
}

export async function deletePhoto(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Photo id is invalid.' });
  if (!(await removePhotoById(id, request.user.id))) {
    return response.status(404).json({ error: 'Photo was not found.' });
  }
  return response.json({ deleted: true });
}
