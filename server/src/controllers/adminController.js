import database from '../database/connection.js';
import { requireRegistrationApproval } from '../config/auth.js';

function parseId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export function getAdminSummary(_request, response) {
  const summary = database.prepare(`
    SELECT
      (SELECT COUNT(*) FROM users) AS registeredUsers,
      (SELECT COUNT(*) FROM users WHERE role = 'student' AND approval_status = 'approved') AS activeStudents,
      (SELECT COUNT(*) FROM users WHERE approval_status = 'pending') AS pendingRegistrations,
      (SELECT COUNT(*) FROM announcements) AS announcements,
      (SELECT COUNT(*) FROM study_resources) AS studyResources,
      (SELECT COUNT(*) FROM assignments) AS assignments,
      (SELECT COUNT(*) FROM class_events) AS events,
      (SELECT COUNT(*) FROM gallery_photos) AS galleryPhotos,
      (SELECT COUNT(*) FROM discussion_posts) AS discussionPosts,
      (SELECT COUNT(*) FROM content_reports WHERE status = 'open') AS openReports
  `).get();
  return response.json({ ...summary, registrationApprovalEnabled: requireRegistrationApproval });
}

export function listAdminUsers(request, response) {
  const status = typeof request.query.status === 'string' ? request.query.status : 'all';
  const query = typeof request.query.q === 'string' ? request.query.q.trim() : '';
  if (!['all', 'pending', 'approved', 'rejected'].includes(status)) {
    return response.status(400).json({ error: 'Choose a valid registration status.' });
  }
  if (query.length > 100) return response.status(400).json({ error: 'Search text is too long.' });

  const clauses = [];
  const values = [];
  if (status !== 'all') {
    clauses.push('approval_status = ?');
    values.push(status);
  }
  if (query) {
    clauses.push('(full_name LIKE ? COLLATE NOCASE OR email LIKE ? COLLATE NOCASE OR roll_number LIKE ? COLLATE NOCASE)');
    const term = `%${query}%`;
    values.push(term, term, term);
  }
  const users = database.prepare(`
    SELECT id, full_name AS fullName, email, roll_number AS rollNumber,
      role, approval_status AS approvalStatus, created_at AS registeredAt
    FROM users
    ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
    ORDER BY CASE approval_status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
      created_at DESC, id DESC
    LIMIT 300
  `).all(...values);
  return response.json({ users });
}

export function setUserApproval(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'User id is invalid.' });
  const status = request.body?.status;
  if (!['approved', 'rejected'].includes(status)) {
    return response.status(400).json({ error: 'Choose approved or rejected.' });
  }
  const user = database.prepare('SELECT id, role FROM users WHERE id = ?').get(id);
  if (!user || user.role !== 'student') return response.status(404).json({ error: 'Student account was not found.' });

  database.prepare('UPDATE users SET approval_status = ? WHERE id = ?').run(status, id);
  if (status === 'rejected') {
    database.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  }
  const updated = database.prepare(`
    SELECT id, full_name AS fullName, email, roll_number AS rollNumber,
      role, approval_status AS approvalStatus, created_at AS registeredAt
    FROM users WHERE id = ?
  `).get(id);
  return response.json({ user: updated });
}

export function getAdminContent(_request, response) {
  const announcements = database.prepare(`
    SELECT announcements.id, announcements.title, announcements.category,
      announcements.is_pinned AS isPinned, announcements.created_at AS createdAt,
      users.full_name AS author
    FROM announcements JOIN users ON users.id = announcements.created_by
    ORDER BY announcements.created_at DESC LIMIT 200
  `).all().map((item) => ({ ...item, isPinned: Boolean(item.isPinned) }));
  const resources = database.prepare(`
    SELECT study_resources.id, study_resources.title, study_resources.subject,
      study_resources.file_type AS fileType, study_resources.original_name AS originalName,
      study_resources.size_bytes AS sizeBytes, study_resources.created_at AS createdAt,
      users.full_name AS uploader
    FROM study_resources JOIN users ON users.id = study_resources.uploaded_by
    ORDER BY study_resources.created_at DESC LIMIT 200
  `).all();
  const assignments = database.prepare(`
    SELECT assignments.id, assignments.title, assignments.subject,
      assignments.deadline_at AS deadlineAt, assignments.created_at AS createdAt,
      users.full_name AS createdBy
    FROM assignments JOIN users ON users.id = assignments.created_by
    ORDER BY assignments.deadline_at LIMIT 200
  `).all();
  const events = database.prepare(`
    SELECT class_events.id, class_events.title, class_events.starts_at AS startsAt,
      class_events.venue, class_events.created_at AS createdAt,
      users.full_name AS createdBy,
      (SELECT COUNT(*) FROM event_registrations WHERE event_id = class_events.id) AS registrationCount
    FROM class_events JOIN users ON users.id = class_events.created_by
    ORDER BY class_events.starts_at DESC LIMIT 200
  `).all();
  const photos = database.prepare(`
    SELECT gallery_photos.id, gallery_photos.title, gallery_photos.caption,
      gallery_photos.created_at AS createdAt, users.full_name AS uploader
    FROM gallery_photos JOIN users ON users.id = gallery_photos.uploaded_by
    ORDER BY gallery_photos.created_at DESC LIMIT 200
  `).all().map((photo) => ({ ...photo, fileUrl: `/api/gallery/${photo.id}/file` }));
  const posts = database.prepare(`
    SELECT discussion_posts.id, discussion_posts.title, discussion_posts.subject,
      discussion_posts.created_at AS createdAt, users.full_name AS author,
      (SELECT COUNT(*) FROM discussion_replies WHERE post_id = discussion_posts.id) AS replyCount
    FROM discussion_posts JOIN users ON users.id = discussion_posts.created_by
    ORDER BY discussion_posts.created_at DESC LIMIT 200
  `).all();
  const polls = database.prepare(`
    SELECT class_polls.id, class_polls.question,
      class_polls.created_at AS createdAt, users.full_name AS createdBy,
      (SELECT COUNT(*) FROM class_poll_votes WHERE poll_id = class_polls.id) AS totalVotes
    FROM class_polls JOIN users ON users.id = class_polls.created_by
    ORDER BY class_polls.created_at DESC LIMIT 200
  `).all();
  const placementResources = database.prepare(`
    SELECT placement_resources.id, placement_resources.title,
      placement_resources.category, placement_resources.resource_url AS resourceUrl,
      placement_resources.created_at AS createdAt, users.full_name AS createdBy
    FROM placement_resources JOIN users ON users.id = placement_resources.created_by
    ORDER BY placement_resources.created_at DESC LIMIT 200
  `).all();
  return response.json({ announcements, resources, assignments, events, photos, posts, polls, placementResources });
}
