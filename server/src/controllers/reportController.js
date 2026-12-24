import database from '../database/connection.js';
import { removePhotoById } from './galleryController.js';
import { removeDiscussionPostById } from './discussionController.js';

const reportableTypes = new Set(['discussion_post', 'gallery_photo']);
const reportReasons = new Set(['inappropriate', 'spam', 'copyright', 'other']);

function parseId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export function createContentReport(request, response) {
  const { targetType, targetId, reason } = request.body || {};
  const id = Number.isSafeInteger(targetId) && targetId > 0 ? targetId : null;
  const details = typeof request.body?.details === 'string' ? request.body.details.trim() : '';
  if (!reportableTypes.has(targetType) || !id) {
    return response.status(400).json({ error: 'Choose a valid post or photo to report.' });
  }
  if (!reportReasons.has(reason) || details.length > 1000) {
    return response.status(400).json({ error: 'Choose a reason and keep details under 1,000 characters.' });
  }

  const target = targetType === 'discussion_post'
    ? database.prepare('SELECT created_by AS ownerId FROM discussion_posts WHERE id = ?').get(id)
    : database.prepare('SELECT uploaded_by AS ownerId FROM gallery_photos WHERE id = ?').get(id);
  if (!target) return response.status(404).json({ error: 'The content was not found.' });
  if (target.ownerId === request.user.id) {
    return response.status(400).json({ error: 'You cannot report your own content.' });
  }

  try {
    const result = database.prepare(`
      INSERT INTO content_reports (reporter_id, target_type, target_id, reason, details)
      VALUES (?, ?, ?, ?, ?)
    `).run(request.user.id, targetType, id, reason, details);
    return response.status(201).json({ report: { id: Number(result.lastInsertRowid), status: 'open' } });
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return response.status(409).json({ error: 'You have already reported this content.' });
    }
    throw error;
  }
}

export function listContentReports(request, response) {
  const status = typeof request.query.status === 'string' ? request.query.status : 'open';
  if (!['open', 'dismissed', 'removed', 'all'].includes(status)) {
    return response.status(400).json({ error: 'Choose a valid report status.' });
  }
  const rows = database.prepare(`
    SELECT reports.id, reports.reporter_id AS reporterId,
      reporter.full_name AS reporter,
      reports.target_type AS targetType, reports.target_id AS targetId,
      reports.reason, reports.details, reports.status,
      reports.created_at AS createdAt, reports.reviewed_at AS reviewedAt,
      reviewer.full_name AS reviewedBy,
      CASE
        WHEN reports.target_type = 'discussion_post' THEN posts.title
        ELSE photos.title
      END AS contentTitle,
      CASE
        WHEN reports.target_type = 'discussion_post' THEN postAuthor.full_name
        ELSE photoAuthor.full_name
      END AS contentAuthor
    FROM content_reports AS reports
    JOIN users AS reporter ON reporter.id = reports.reporter_id
    LEFT JOIN users AS reviewer ON reviewer.id = reports.reviewed_by
    LEFT JOIN discussion_posts AS posts
      ON reports.target_type = 'discussion_post' AND posts.id = reports.target_id
    LEFT JOIN users AS postAuthor ON postAuthor.id = posts.created_by
    LEFT JOIN gallery_photos AS photos
      ON reports.target_type = 'gallery_photo' AND photos.id = reports.target_id
    LEFT JOIN users AS photoAuthor ON photoAuthor.id = photos.uploaded_by
    ${status === 'all' ? '' : 'WHERE reports.status = ?'}
    ORDER BY CASE reports.status WHEN 'open' THEN 0 ELSE 1 END, reports.created_at DESC
    LIMIT 300
  `).all(...(status === 'all' ? [] : [status]));
  return response.json({ reports: rows });
}

export async function reviewContentReport(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Report id is invalid.' });
  const decision = request.body?.decision;
  if (!['dismissed', 'removed'].includes(decision)) {
    return response.status(400).json({ error: 'Choose dismissed or removed.' });
  }
  const report = database.prepare(`
    SELECT target_type AS targetType, target_id AS targetId, status
    FROM content_reports WHERE id = ?
  `).get(id);
  if (!report) return response.status(404).json({ error: 'Report was not found.' });
  if (report.status !== 'open') return response.status(409).json({ error: 'This report has already been reviewed.' });

  if (decision === 'removed') {
    if (report.targetType === 'discussion_post') {
      removeDiscussionPostById(report.targetId, request.user.id);
    } else {
      await removePhotoById(report.targetId, request.user.id);
    }
  }
  database.prepare(`
    UPDATE content_reports
    SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = 'open'
  `).run(decision, request.user.id, id);
  return response.json({ report: { id, status: decision } });
}
