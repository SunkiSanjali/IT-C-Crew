import database from '../database/connection.js';

const categories = new Set(['academic', 'class_update', 'general']);

function readText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function parseId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function getAnnouncement(id) {
  const announcement = database.prepare(`
    SELECT announcements.id, announcements.title, announcements.body,
      announcements.category, announcements.is_pinned AS isPinned,
      announcements.created_at AS createdAt, announcements.updated_at AS updatedAt,
      users.full_name AS author
    FROM announcements
    JOIN users ON users.id = announcements.created_by
    WHERE announcements.id = ?
  `).get(id);
  return announcement ? { ...announcement, isPinned: Boolean(announcement.isPinned) } : null;
}

function validateAnnouncement(body = {}) {
  const title = readText(body.title);
  const content = readText(body.body);
  const category = readText(body.category);
  const isPinned = body.isPinned === true;
  const fields = {};
  if (title.length < 3 || title.length > 160) fields.title = 'Enter a title between 3 and 160 characters.';
  if (!content || content.length > 4000) fields.body = 'Enter announcement details up to 4,000 characters.';
  if (!categories.has(category)) fields.category = 'Choose an announcement category.';
  if (body.isPinned !== undefined && typeof body.isPinned !== 'boolean') fields.isPinned = 'Pinned status must be true or false.';
  return { title, content, category, isPinned, fields };
}

export function listAnnouncements(_request, response) {
  const rows = database.prepare(`
    SELECT announcements.id, announcements.title, announcements.body,
      announcements.category, announcements.is_pinned AS isPinned,
      announcements.created_at AS createdAt, announcements.updated_at AS updatedAt,
      users.full_name AS author
    FROM announcements
    JOIN users ON users.id = announcements.created_by
    ORDER BY announcements.is_pinned DESC, announcements.created_at DESC, announcements.id DESC
    LIMIT 200
  `).all();
  return response.json({ announcements: rows.map((announcement) => ({
    ...announcement,
    isPinned: Boolean(announcement.isPinned),
  })) });
}

export function createAnnouncement(request, response) {
  const values = validateAnnouncement(request.body);
  if (Object.keys(values.fields).length) {
    return response.status(400).json({ error: 'Please correct the announcement details.', fields: values.fields });
  }
  const result = database.prepare(`
    INSERT INTO announcements (title, body, category, is_pinned, created_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(values.title, values.content, values.category, Number(values.isPinned), request.user.id);
  return response.status(201).json({ announcement: getAnnouncement(Number(result.lastInsertRowid)) });
}

export function updateAnnouncement(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Announcement id is invalid.' });
  const exists = database.prepare('SELECT id FROM announcements WHERE id = ?').get(id);
  if (!exists) return response.status(404).json({ error: 'Announcement was not found.' });

  const values = validateAnnouncement(request.body);
  if (Object.keys(values.fields).length) {
    return response.status(400).json({ error: 'Please correct the announcement details.', fields: values.fields });
  }
  database.prepare(`
    UPDATE announcements
    SET title = ?, body = ?, category = ?, is_pinned = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(values.title, values.content, values.category, Number(values.isPinned), id);
  return response.json({ announcement: getAnnouncement(id) });
}

export function deleteAnnouncement(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Announcement id is invalid.' });
  const result = database.prepare('DELETE FROM announcements WHERE id = ?').run(id);
  if (!result.changes) return response.status(404).json({ error: 'Announcement was not found.' });
  return response.json({ deleted: true });
}
