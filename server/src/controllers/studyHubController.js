import { access, open, unlink } from 'node:fs/promises';
import { basename, extname, resolve, sep } from 'node:path';
import database from '../database/connection.js';
import { getFileType, uploadDirectory } from '../config/studyFiles.js';

function fileTypeFromContent(extension, bytes) {
  if (extension === '.pdf') return bytes.subarray(0, 5).toString('ascii') === '%PDF-';
  if (extension === '.docx' || extension === '.pptx') {
    return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  }
  if (extension === '.jpg' || extension === '.jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (extension === '.png') {
    return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (extension === '.gif') {
    const signature = bytes.subarray(0, 6).toString('ascii');
    return signature === 'GIF87a' || signature === 'GIF89a';
  }
  if (extension === '.webp') {
    return bytes.subarray(0, 4).toString('ascii') === 'RIFF'
      && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

async function hasExpectedSignature(file) {
  const handle = await open(file.path, 'r');
  try {
    const bytes = Buffer.alloc(12);
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
    return fileTypeFromContent(file.extension, bytes.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

async function removeUploadedFile(filePath) {
  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function getResource(id, userId) {
  return database.prepare(`
    SELECT
      resources.id,
      resources.title,
      resources.subject,
      resources.unit,
      resources.original_name AS originalName,
      resources.mime_type AS mimeType,
      resources.file_type AS fileType,
      resources.extension,
      resources.size_bytes AS sizeBytes,
      resources.created_at AS uploadedAt,
      users.full_name AS uploader,
      EXISTS (
        SELECT 1 FROM resource_bookmarks
        WHERE resource_bookmarks.resource_id = resources.id
          AND resource_bookmarks.user_id = ?
      ) AS isBookmarked
    FROM study_resources AS resources
    JOIN users ON users.id = resources.uploaded_by
    WHERE resources.id = ?
  `).get(userId, id);
}

function publicResource(resource) {
  return {
    ...resource,
    isBookmarked: Boolean(resource.isBookmarked),
    downloadUrl: `/api/study-hub/resources/${resource.id}/download`,
  };
}

function parseResourceId(value) {
  if (!/^[1-9]\d*$/.test(value || '')) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export function listSubjects(_request, response) {
  const subjects = database.prepare(`
    SELECT DISTINCT subject
    FROM study_resources
    ORDER BY subject COLLATE NOCASE
  `).all().map(({ subject }) => subject);
  return response.json({ subjects });
}

export function listResources(request, response) {
  const query = typeof request.query.q === 'string' ? request.query.q.trim() : '';
  const subject = typeof request.query.subject === 'string' ? request.query.subject.trim() : '';
  const fileType = typeof request.query.fileType === 'string' ? request.query.fileType.trim().toLowerCase() : '';
  const bookmarkedOnly = request.query.bookmarkedOnly === 'true';
  if (query.length > 100 || subject.length > 80) {
    return response.status(400).json({ error: 'Search text or subject is too long.' });
  }
  if (fileType && !['pdf', 'docx', 'pptx', 'image'].includes(fileType)) {
    return response.status(400).json({ error: 'Choose a supported file type filter.' });
  }

  const clauses = [];
  const values = [request.user.id];
  if (query) {
    const searchTerm = `%${query}%`;
    clauses.push(`(
      resources.title LIKE ? COLLATE NOCASE
      OR resources.subject LIKE ? COLLATE NOCASE
      OR resources.unit LIKE ? COLLATE NOCASE
      OR resources.original_name LIKE ? COLLATE NOCASE
      OR users.full_name LIKE ? COLLATE NOCASE
    )`);
    values.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
  }
  if (subject) {
    clauses.push('resources.subject = ? COLLATE NOCASE');
    values.push(subject);
  }
  if (fileType) {
    clauses.push('resources.file_type = ?');
    values.push(fileType);
  }
  if (bookmarkedOnly) {
    clauses.push('EXISTS (SELECT 1 FROM resource_bookmarks WHERE resource_id = resources.id AND user_id = ?)');
    values.push(request.user.id);
  }

  const whereClause = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = database.prepare(`
    SELECT
      resources.id,
      resources.title,
      resources.subject,
      resources.unit,
      resources.original_name AS originalName,
      resources.mime_type AS mimeType,
      resources.file_type AS fileType,
      resources.extension,
      resources.size_bytes AS sizeBytes,
      resources.created_at AS uploadedAt,
      users.full_name AS uploader,
      EXISTS (
        SELECT 1 FROM resource_bookmarks
        WHERE resource_bookmarks.resource_id = resources.id
          AND resource_bookmarks.user_id = ?
      ) AS isBookmarked
    FROM study_resources AS resources
    JOIN users ON users.id = resources.uploaded_by
    ${whereClause}
    ORDER BY resources.created_at DESC, resources.id DESC
    LIMIT 100
  `).all(...values);

  return response.json({ resources: rows.map(publicResource) });
}

export async function createResource(request, response) {
  if (!request.file) {
    return response.status(400).json({ error: 'Select a file to upload.', fields: { file: 'A resource file is required.' } });
  }

  const title = typeof request.body.title === 'string' ? request.body.title.trim() : '';
  const subject = typeof request.body.subject === 'string' ? request.body.subject.trim() : '';
  const unit = typeof request.body.unit === 'string' ? request.body.unit.trim() : '';
  const fields = {};
  if (title.length < 3 || title.length > 120) fields.title = 'Enter a title between 3 and 120 characters.';
  if (subject.length < 2 || subject.length > 80) fields.subject = 'Enter a subject between 2 and 80 characters.';
  if (unit.length < 2 || unit.length > 60) fields.unit = 'Enter a unit between 2 and 60 characters.';
  if (Object.keys(fields).length) {
    await removeUploadedFile(request.file.path);
    return response.status(400).json({ error: 'Please correct the resource details.', fields });
  }

  const extension = extname(request.file.originalname).toLowerCase();
  const fileType = getFileType(extension);
  if (!fileType || !(await hasExpectedSignature({ ...request.file, extension }))) {
    await removeUploadedFile(request.file.path);
    return response.status(400).json({ error: 'The file contents do not match the selected file type.' });
  }

  let result;
  try {
    result = database.prepare(`
      INSERT INTO study_resources (
        title, subject, unit, original_name, stored_name, mime_type,
        file_type, extension, size_bytes, uploaded_by
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      title,
      subject,
      unit,
      basename(request.file.originalname.replace(/\\/g, '/')),
      request.file.filename,
      fileType.mime,
      fileType.type,
      extension,
      request.file.size,
      request.user.id,
    );
  } catch (error) {
    await removeUploadedFile(request.file.path);
    throw error;
  }

  const resource = getResource(Number(result.lastInsertRowid), request.user.id);
  return response.status(201).json({ resource: publicResource(resource) });
}

export async function downloadResource(request, response, next) {
  const id = parseResourceId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Resource id is invalid.' });

  const resource = database.prepare(`
    SELECT stored_name AS storedName, original_name AS originalName, mime_type AS mimeType
    FROM study_resources
    WHERE id = ?
  `).get(id);
  if (!resource) return response.status(404).json({ error: 'Resource was not found.' });

  const filePath = resolve(uploadDirectory, resource.storedName);
  if (!filePath.startsWith(`${uploadDirectory}${sep}`)) {
    return response.status(404).json({ error: 'Resource file was not found.' });
  }
  try {
    await access(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') return response.status(404).json({ error: 'Resource file was not found.' });
    throw error;
  }

  return response.download(filePath, basename(resource.originalName), {
    headers: {
      'Content-Type': resource.mimeType,
      'X-Content-Type-Options': 'nosniff',
    },
  }, (error) => {
    if (error) next(error);
  });
}

export function bookmarkResource(request, response) {
  const id = parseResourceId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Resource id is invalid.' });

  const exists = database.prepare('SELECT id FROM study_resources WHERE id = ?').get(id);
  if (!exists) return response.status(404).json({ error: 'Resource was not found.' });

  database.prepare(`
    INSERT OR IGNORE INTO resource_bookmarks (user_id, resource_id)
    VALUES (?, ?)
  `).run(request.user.id, id);
  return response.json({ bookmarked: true });
}

export function removeBookmark(request, response) {
  const id = parseResourceId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Resource id is invalid.' });

  const exists = database.prepare('SELECT id FROM study_resources WHERE id = ?').get(id);
  if (!exists) return response.status(404).json({ error: 'Resource was not found.' });

  database.prepare(`
    DELETE FROM resource_bookmarks
    WHERE user_id = ? AND resource_id = ?
  `).run(request.user.id, id);
  return response.json({ bookmarked: false });
}

export async function deleteResource(request, response) {
  const id = parseResourceId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Resource id is invalid.' });
  const resource = database.prepare('SELECT stored_name AS storedName FROM study_resources WHERE id = ?').get(id);
  if (!resource) return response.status(404).json({ error: 'Resource was not found.' });

  const filePath = resolve(uploadDirectory, resource.storedName);
  if (!filePath.startsWith(`${uploadDirectory}${sep}`)) {
    return response.status(404).json({ error: 'Resource file was not found.' });
  }
  database.prepare('DELETE FROM study_resources WHERE id = ?').run(id);
  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return response.json({ deleted: true });
}
