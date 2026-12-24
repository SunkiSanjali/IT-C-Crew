import database from '../database/connection.js';

export function getDashboardOverview(request, response) {
  const stats = database.prepare(`
    SELECT
      (SELECT COUNT(*) FROM users WHERE role = 'student' AND approval_status = 'approved') AS classmates,
      (SELECT COUNT(*) FROM study_resources) AS studyResources,
      (SELECT COUNT(*) FROM assignments
        WHERE NOT EXISTS (
          SELECT 1 FROM assignment_completions
          WHERE assignment_completions.assignment_id = assignments.id
            AND assignment_completions.user_id = ?
        )) AS openAssignments,
      (SELECT COUNT(*) FROM discussion_replies
        WHERE created_at >= datetime('now', '-7 days')) AS repliesThisWeek
  `).get(request.user.id);

  const announcements = database.prepare(`
    SELECT announcements.id, announcements.title, announcements.body,
      announcements.category, announcements.is_pinned AS isPinned,
      announcements.created_at AS createdAt, users.full_name AS author
    FROM announcements JOIN users ON users.id = announcements.created_by
    ORDER BY announcements.is_pinned DESC, announcements.created_at DESC
    LIMIT 3
  `).all().map((item) => ({ ...item, isPinned: Boolean(item.isPinned) }));
  const resources = database.prepare(`
    SELECT study_resources.id, study_resources.title, study_resources.subject,
      study_resources.file_type AS fileType,
      study_resources.created_at AS createdAt, users.full_name AS uploader
    FROM study_resources JOIN users ON users.id = study_resources.uploaded_by
    ORDER BY study_resources.created_at DESC, study_resources.id DESC
    LIMIT 3
  `).all();
  const upcomingAssignments = database.prepare(`
    SELECT assignments.id, assignments.title, assignments.subject,
      assignments.deadline_at AS deadlineAt
    FROM assignments
    WHERE NOT EXISTS (
      SELECT 1 FROM assignment_completions
      WHERE assignment_completions.assignment_id = assignments.id
        AND assignment_completions.user_id = ?
    )
    ORDER BY assignments.deadline_at
    LIMIT 3
  `).all(request.user.id);
  const upcomingEvents = database.prepare(`
    SELECT class_events.id, class_events.title, class_events.starts_at AS startsAt,
      class_events.venue,
      (SELECT COUNT(*) FROM event_registrations WHERE event_id = class_events.id) AS registrationCount
    FROM class_events
    WHERE class_events.starts_at >= ?
    ORDER BY class_events.starts_at
    LIMIT 3
  `).all(new Date().toISOString());
  const resourceOfTheWeek = database.prepare(`
    SELECT study_resources.id, study_resources.title, study_resources.subject,
      study_resources.file_type AS fileType,
      study_resources.created_at AS createdAt, users.full_name AS uploader
    FROM study_resources
    JOIN users ON users.id = study_resources.uploaded_by
    WHERE study_resources.created_at >= datetime('now', '-7 days')
    ORDER BY study_resources.created_at DESC, study_resources.id DESC
    LIMIT 1
  `).get() || null;
  const activityFeed = database.prepare(`
    SELECT feed.activityType, feed.activityId, feed.title, feed.actor, feed.createdAt
    FROM (
      SELECT 'discussion' AS activityType, discussion_posts.id AS activityId,
        discussion_posts.title, users.full_name AS actor,
        discussion_posts.created_at AS createdAt
      FROM discussion_posts
      JOIN users ON users.id = discussion_posts.created_by
      UNION ALL
      SELECT 'reply', discussion_replies.id, discussion_posts.title,
        users.full_name, discussion_replies.created_at
      FROM discussion_replies
      JOIN discussion_posts ON discussion_posts.id = discussion_replies.post_id
      JOIN users ON users.id = discussion_replies.created_by
      UNION ALL
      SELECT 'resource', study_resources.id, study_resources.title,
        users.full_name, study_resources.created_at
      FROM study_resources
      JOIN users ON users.id = study_resources.uploaded_by
      UNION ALL
      SELECT 'photo', gallery_photos.id, gallery_photos.title,
        users.full_name, gallery_photos.created_at
      FROM gallery_photos
      JOIN users ON users.id = gallery_photos.uploaded_by
    ) AS feed
    ORDER BY feed.createdAt DESC, feed.activityId DESC
    LIMIT 6
  `).all();
  const leaderboard = database.prepare(`
    SELECT users.id, users.full_name AS fullName, COUNT(*) AS contributionCount
    FROM (
      SELECT created_by AS userId FROM discussion_posts
      WHERE created_at >= datetime('now', '-7 days')
      UNION ALL
      SELECT created_by FROM discussion_replies
      WHERE created_at >= datetime('now', '-7 days')
      UNION ALL
      SELECT uploaded_by FROM study_resources
      WHERE created_at >= datetime('now', '-7 days')
      UNION ALL
      SELECT uploaded_by FROM gallery_photos
      WHERE created_at >= datetime('now', '-7 days')
    ) AS contributions
    JOIN users ON users.id = contributions.userId
    WHERE users.role = 'student' AND users.approval_status = 'approved'
    GROUP BY users.id
    ORDER BY contributionCount DESC, users.full_name COLLATE NOCASE
    LIMIT 5
  `).all();
  const recentMemories = database.prepare(`
    SELECT gallery_photos.id, gallery_photos.title, gallery_photos.caption,
      gallery_photos.created_at AS createdAt,
      users.full_name AS uploader
    FROM gallery_photos
    JOIN users ON users.id = gallery_photos.uploaded_by
    ORDER BY gallery_photos.created_at DESC, gallery_photos.id DESC
    LIMIT 4
  `).all().map((photo) => ({ ...photo, fileUrl: `/api/gallery/${photo.id}/file` }));
  const activityRows = database.prepare(`
    SELECT activity_date AS day, SUM(activity_count) AS count
    FROM (
      SELECT date(created_at) AS activity_date, COUNT(*) AS activity_count
      FROM discussion_posts WHERE created_at >= date('now', '-6 days') GROUP BY date(created_at)
      UNION ALL
      SELECT date(created_at), COUNT(*) FROM discussion_replies
      WHERE created_at >= date('now', '-6 days') GROUP BY date(created_at)
      UNION ALL
      SELECT date(created_at), COUNT(*) FROM study_resources
      WHERE created_at >= date('now', '-6 days') GROUP BY date(created_at)
    )
    GROUP BY activity_date
  `).all();
  const activityByDate = new Map(activityRows.map(({ day, count }) => [day, count]));
  const weeklyActivity = Array.from({ length: 7 }, (_value, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = date.toISOString().slice(0, 10);
    return {
      date: key,
      day: new Intl.DateTimeFormat('en', { weekday: 'short' }).format(date).slice(0, 1),
      count: activityByDate.get(key) || 0,
    };
  });

  return response.json({
    stats,
    announcements,
    resources,
    upcomingAssignments,
    upcomingEvents,
    weeklyActivity,
    resourceOfTheWeek,
    activityFeed,
    leaderboard,
    recentMemories,
  });
}
