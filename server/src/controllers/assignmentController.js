import database from '../database/connection.js';

function parseId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function readText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function parseDate(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function getAssignment(id, userId) {
  const assignment = database.prepare(`
    SELECT
      assignments.id,
      assignments.title,
      assignments.subject,
      assignments.description,
      assignments.deadline_at AS deadlineAt,
      assignments.created_at AS createdAt,
      users.full_name AS createdBy,
      EXISTS (
        SELECT 1 FROM assignment_completions
        WHERE assignment_completions.assignment_id = assignments.id
          AND assignment_completions.user_id = ?
      ) AS isCompleted
    FROM assignments
    JOIN users ON users.id = assignments.created_by
    WHERE assignments.id = ?
  `).get(userId, id);
  return assignment ? { ...assignment, isCompleted: Boolean(assignment.isCompleted) } : null;
}

export function listAssignmentSubjects(_request, response) {
  const subjects = database.prepare(`
    SELECT DISTINCT subject
    FROM assignments
    ORDER BY subject COLLATE NOCASE
  `).all().map(({ subject }) => subject);
  return response.json({ subjects });
}

export function listAssignments(request, response) {
  const status = typeof request.query.status === 'string' ? request.query.status : 'upcoming';
  const subject = typeof request.query.subject === 'string' ? request.query.subject.trim() : '';
  if (!['upcoming', 'completed'].includes(status)) {
    return response.status(400).json({ error: 'Choose upcoming or completed assignments.' });
  }
  if (subject.length > 80) {
    return response.status(400).json({ error: 'Subject filter is too long.' });
  }

  const clauses = [];
  const values = [request.user.id];
  if (status === 'completed') {
    clauses.push(`EXISTS (
      SELECT 1 FROM assignment_completions
      WHERE assignment_completions.assignment_id = assignments.id
        AND assignment_completions.user_id = ?
    )`);
    values.push(request.user.id);
  } else {
    clauses.push(`NOT EXISTS (
      SELECT 1 FROM assignment_completions
      WHERE assignment_completions.assignment_id = assignments.id
        AND assignment_completions.user_id = ?
    )`);
    values.push(request.user.id);
  }
  if (subject) {
    clauses.push('assignments.subject = ? COLLATE NOCASE');
    values.push(subject);
  }

  const rows = database.prepare(`
    SELECT
      assignments.id,
      assignments.title,
      assignments.subject,
      assignments.description,
      assignments.deadline_at AS deadlineAt,
      assignments.created_at AS createdAt,
      users.full_name AS createdBy,
      EXISTS (
        SELECT 1 FROM assignment_completions
        WHERE assignment_completions.assignment_id = assignments.id
          AND assignment_completions.user_id = ?
      ) AS isCompleted
    FROM assignments
    JOIN users ON users.id = assignments.created_by
    WHERE ${clauses.join(' AND ')}
    ORDER BY assignments.deadline_at ASC, assignments.id DESC
    LIMIT 200
  `).all(...values);

  return response.json({
    assignments: rows.map((assignment) => ({ ...assignment, isCompleted: Boolean(assignment.isCompleted) })),
  });
}

export function createAssignment(request, response) {
  const title = readText(request.body?.title);
  const subject = readText(request.body?.subject);
  const description = readText(request.body?.description);
  const deadlineAt = parseDate(request.body?.deadlineAt);
  const fields = {};
  if (title.length < 3 || title.length > 120) fields.title = 'Enter a title between 3 and 120 characters.';
  if (subject.length < 2 || subject.length > 80) fields.subject = 'Enter a subject between 2 and 80 characters.';
  if (!description || description.length > 2000) fields.description = 'Enter a description up to 2,000 characters.';
  if (!deadlineAt) fields.deadlineAt = 'Choose a valid deadline.';
  if (Object.keys(fields).length) {
    return response.status(400).json({ error: 'Please correct the assignment details.', fields });
  }

  const result = database.prepare(`
    INSERT INTO assignments (title, subject, description, deadline_at, created_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(title, subject, description, deadlineAt, request.user.id);
  return response.status(201).json({
    assignment: getAssignment(Number(result.lastInsertRowid), request.user.id),
  });
}

export function updateAssignment(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Assignment id is invalid.' });
  if (!database.prepare('SELECT id FROM assignments WHERE id = ?').get(id)) {
    return response.status(404).json({ error: 'Assignment was not found.' });
  }

  const title = readText(request.body?.title);
  const subject = readText(request.body?.subject);
  const description = readText(request.body?.description);
  const deadlineAt = parseDate(request.body?.deadlineAt);
  const fields = {};
  if (title.length < 3 || title.length > 120) fields.title = 'Enter a title between 3 and 120 characters.';
  if (subject.length < 2 || subject.length > 80) fields.subject = 'Enter a subject between 2 and 80 characters.';
  if (!description || description.length > 2000) fields.description = 'Enter a description up to 2,000 characters.';
  if (!deadlineAt) fields.deadlineAt = 'Choose a valid deadline.';
  if (Object.keys(fields).length) {
    return response.status(400).json({ error: 'Please correct the assignment details.', fields });
  }
  database.prepare(`
    UPDATE assignments
    SET title = ?, subject = ?, description = ?, deadline_at = ?
    WHERE id = ?
  `).run(title, subject, description, deadlineAt, id);
  return response.json({ assignment: getAssignment(id, request.user.id) });
}

export function deleteAssignment(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Assignment id is invalid.' });
  const result = database.prepare('DELETE FROM assignments WHERE id = ?').run(id);
  if (!result.changes) return response.status(404).json({ error: 'Assignment was not found.' });
  return response.json({ deleted: true });
}

export function setAssignmentCompletion(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Assignment id is invalid.' });
  if (typeof request.body?.completed !== 'boolean') {
    return response.status(400).json({ error: 'Completion status must be true or false.' });
  }

  const assignment = database.prepare('SELECT id FROM assignments WHERE id = ?').get(id);
  if (!assignment) return response.status(404).json({ error: 'Assignment was not found.' });

  if (request.body.completed) {
    database.prepare(`
      INSERT OR IGNORE INTO assignment_completions (assignment_id, user_id)
      VALUES (?, ?)
    `).run(id, request.user.id);
  } else {
    database.prepare(`
      DELETE FROM assignment_completions
      WHERE assignment_id = ? AND user_id = ?
    `).run(id, request.user.id);
  }
  return response.json({ assignment: getAssignment(id, request.user.id) });
}
