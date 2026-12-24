import database from '../database/connection.js';

const categories = new Set(['aptitude', 'coding', 'interview', 'resume', 'other']);

function parseId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function readValues(body = {}) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const resourceUrl = typeof body.resourceUrl === 'string' ? body.resourceUrl.trim() : '';
  const fields = {};
  if (title.length < 3 || title.length > 120) fields.title = 'Enter a title between 3 and 120 characters.';
  if (!categories.has(category)) fields.category = 'Choose a placement category.';
  if (!description || description.length > 2000) fields.description = 'Enter a description up to 2,000 characters.';
  try {
    const url = new URL(resourceUrl);
    if (!['https:', 'http:'].includes(url.protocol)) fields.resourceUrl = 'Use a valid HTTP or HTTPS resource link.';
  } catch {
    fields.resourceUrl = 'Enter a valid HTTP or HTTPS resource link.';
  }
  return { title, category, description, resourceUrl, fields };
}

function getResource(id) {
  return database.prepare(`
    SELECT placement_resources.id, placement_resources.title, placement_resources.category,
      placement_resources.description, placement_resources.resource_url AS resourceUrl,
      placement_resources.created_at AS createdAt,
      users.full_name AS createdBy
    FROM placement_resources
    JOIN users ON users.id = placement_resources.created_by
    WHERE placement_resources.id = ?
  `).get(id);
}

export function listPlacementResources(request, response) {
  const category = typeof request.query.category === 'string' ? request.query.category.trim() : '';
  if (category && !categories.has(category)) {
    return response.status(400).json({ error: 'Choose a valid placement category.' });
  }
  const resources = database.prepare(`
    SELECT placement_resources.id, placement_resources.title, placement_resources.category,
      placement_resources.description, placement_resources.resource_url AS resourceUrl,
      placement_resources.created_at AS createdAt,
      users.full_name AS createdBy
    FROM placement_resources
    JOIN users ON users.id = placement_resources.created_by
    ${category ? 'WHERE placement_resources.category = ?' : ''}
    ORDER BY placement_resources.created_at DESC, placement_resources.id DESC
    LIMIT 200
  `).all(...(category ? [category] : []));
  return response.json({ resources });
}

export function createPlacementResource(request, response) {
  const values = readValues(request.body);
  if (Object.keys(values.fields).length) {
    return response.status(400).json({ error: 'Please correct the placement resource details.', fields: values.fields });
  }
  const result = database.prepare(`
    INSERT INTO placement_resources (title, category, description, resource_url, created_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(values.title, values.category, values.description, values.resourceUrl, request.user.id);
  return response.status(201).json({ resource: getResource(Number(result.lastInsertRowid)) });
}

export function updatePlacementResource(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Placement resource id is invalid.' });
  if (!database.prepare('SELECT id FROM placement_resources WHERE id = ?').get(id)) {
    return response.status(404).json({ error: 'Placement resource was not found.' });
  }
  const values = readValues(request.body);
  if (Object.keys(values.fields).length) {
    return response.status(400).json({ error: 'Please correct the placement resource details.', fields: values.fields });
  }
  database.prepare(`
    UPDATE placement_resources
    SET title = ?, category = ?, description = ?, resource_url = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(values.title, values.category, values.description, values.resourceUrl, id);
  return response.json({ resource: getResource(id) });
}

export function deletePlacementResource(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Placement resource id is invalid.' });
  const result = database.prepare('DELETE FROM placement_resources WHERE id = ?').run(id);
  if (!result.changes) return response.status(404).json({ error: 'Placement resource was not found.' });
  return response.json({ deleted: true });
}
