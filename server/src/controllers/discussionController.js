import database from '../database/connection.js';

function parseId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function readText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function getDiscussionPosts(rows, userId) {
  if (!rows.length) return [];
  const ids = rows.map(({ id }) => id);
  const placeholders = ids.map(() => '?').join(', ');
  const replies = database.prepare(`
    SELECT discussion_replies.id, discussion_replies.post_id AS postId,
      discussion_replies.body, discussion_replies.created_at AS createdAt,
      users.id AS authorId, users.full_name AS author
    FROM discussion_replies
    JOIN users ON users.id = discussion_replies.created_by
    WHERE discussion_replies.post_id IN (${placeholders})
    ORDER BY discussion_replies.created_at, discussion_replies.id
  `).all(...ids);
  const reactions = database.prepare(`
    SELECT post_id AS postId, COUNT(*) AS reactionCount,
      MAX(user_id = ?) AS isReacted
    FROM discussion_reactions
    WHERE post_id IN (${placeholders})
    GROUP BY post_id
  `).all(userId, ...ids);
  const reactionsByPost = new Map(reactions.map((reaction) => [reaction.postId, reaction]));
  const repliesByPost = new Map();
  for (const reply of replies) {
    if (!repliesByPost.has(reply.postId)) repliesByPost.set(reply.postId, []);
    repliesByPost.get(reply.postId).push(reply);
  }
  return rows.map((post) => ({
    ...post,
    replies: repliesByPost.get(post.id) || [],
    reactionCount: reactionsByPost.get(post.id)?.reactionCount || 0,
    isReacted: Boolean(reactionsByPost.get(post.id)?.isReacted),
  }));
}

export function listDiscussionPosts(request, response) {
  const query = typeof request.query.q === 'string' ? request.query.q.trim() : '';
  const subject = typeof request.query.subject === 'string' ? request.query.subject.trim() : '';
  if (query.length > 100 || subject.length > 80) {
    return response.status(400).json({ error: 'Search text or subject is too long.' });
  }

  const clauses = [];
  const values = [];
  if (query) {
    const term = `%${query}%`;
    clauses.push('(discussion_posts.title LIKE ? COLLATE NOCASE OR discussion_posts.body LIKE ? COLLATE NOCASE OR discussion_posts.subject LIKE ? COLLATE NOCASE)');
    values.push(term, term, term);
  }
  if (subject) {
    clauses.push('discussion_posts.subject = ? COLLATE NOCASE');
    values.push(subject);
  }

  const rows = database.prepare(`
    SELECT discussion_posts.id, discussion_posts.title, discussion_posts.subject,
      discussion_posts.body, discussion_posts.created_at AS createdAt,
      discussion_posts.updated_at AS updatedAt,
      users.id AS authorId, users.full_name AS author
    FROM discussion_posts
    JOIN users ON users.id = discussion_posts.created_by
    ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
    ORDER BY discussion_posts.created_at DESC, discussion_posts.id DESC
    LIMIT 100
  `).all(...values);
  return response.json({ posts: getDiscussionPosts(rows, request.user.id) });
}

export function createDiscussionPost(request, response) {
  const title = readText(request.body?.title);
  const subject = readText(request.body?.subject);
  const body = readText(request.body?.body);
  const fields = {};
  if (title.length < 4 || title.length > 160) fields.title = 'Enter a title between 4 and 160 characters.';
  if (subject.length < 2 || subject.length > 80) fields.subject = 'Enter a subject between 2 and 80 characters.';
  if (body.length < 5 || body.length > 4000) fields.body = 'Enter a post between 5 and 4,000 characters.';
  if (Object.keys(fields).length) {
    return response.status(400).json({ error: 'Please correct the discussion details.', fields });
  }

  const result = database.prepare(`
    INSERT INTO discussion_posts (title, subject, body, created_by)
    VALUES (?, ?, ?, ?)
  `).run(title, subject, body, request.user.id);
  const rows = database.prepare(`
    SELECT discussion_posts.id, discussion_posts.title, discussion_posts.subject,
      discussion_posts.body, discussion_posts.created_at AS createdAt,
      discussion_posts.updated_at AS updatedAt,
      users.id AS authorId, users.full_name AS author
    FROM discussion_posts JOIN users ON users.id = discussion_posts.created_by
    WHERE discussion_posts.id = ?
  `).all(Number(result.lastInsertRowid));
  return response.status(201).json({ post: getDiscussionPosts(rows, request.user.id)[0] });
}

export function createDiscussionReply(request, response) {
  const postId = parseId(request.params.id);
  if (!postId) return response.status(400).json({ error: 'Discussion id is invalid.' });
  const body = readText(request.body?.body);
  if (body.length < 1 || body.length > 2000) {
    return response.status(400).json({ error: 'Enter a reply up to 2,000 characters.', fields: { body: 'Reply is required.' } });
  }
  const post = database.prepare('SELECT id FROM discussion_posts WHERE id = ?').get(postId);
  if (!post) return response.status(404).json({ error: 'Discussion was not found.' });

  const result = database.prepare(`
    INSERT INTO discussion_replies (post_id, body, created_by)
    VALUES (?, ?, ?)
  `).run(postId, body, request.user.id);
  const reply = database.prepare(`
    SELECT discussion_replies.id, discussion_replies.post_id AS postId,
      discussion_replies.body, discussion_replies.created_at AS createdAt,
      users.id AS authorId, users.full_name AS author
    FROM discussion_replies JOIN users ON users.id = discussion_replies.created_by
    WHERE discussion_replies.id = ?
  `).get(Number(result.lastInsertRowid));
  return response.status(201).json({ reply });
}

export function setDiscussionReaction(request, response) {
  const postId = parseId(request.params.id);
  if (!postId) return response.status(400).json({ error: 'Discussion id is invalid.' });
  if (typeof request.body?.reacted !== 'boolean') {
    return response.status(400).json({ error: 'Reaction state must be true or false.' });
  }
  const post = database.prepare('SELECT id FROM discussion_posts WHERE id = ?').get(postId);
  if (!post) return response.status(404).json({ error: 'Discussion was not found.' });

  if (request.body.reacted) {
    database.prepare('INSERT OR IGNORE INTO discussion_reactions (post_id, user_id) VALUES (?, ?)').run(postId, request.user.id);
  } else {
    database.prepare('DELETE FROM discussion_reactions WHERE post_id = ? AND user_id = ?').run(postId, request.user.id);
  }

  const state = database.prepare(`
    SELECT COUNT(*) AS reactionCount,
      EXISTS (SELECT 1 FROM discussion_reactions WHERE post_id = ? AND user_id = ?) AS isReacted
    FROM discussion_reactions
    WHERE post_id = ?
  `).get(postId, request.user.id, postId);
  return response.json({ reactionCount: state.reactionCount, isReacted: Boolean(state.isReacted) });
}

export function removeDiscussionPostById(id, reviewerId) {
  const remove = database.transaction(() => {
    const result = database.prepare('DELETE FROM discussion_posts WHERE id = ?').run(id);
    if (!result.changes) return false;
    database.prepare(`
      UPDATE content_reports
      SET status = 'removed', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP
      WHERE target_type = 'discussion_post' AND target_id = ? AND status = 'open'
    `).run(reviewerId, id);
    return true;
  });
  return remove();
}

export function deleteDiscussionPost(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Discussion id is invalid.' });
  if (!removeDiscussionPostById(id, request.user.id)) {
    return response.status(404).json({ error: 'Discussion was not found.' });
  }
  return response.json({ deleted: true });
}
