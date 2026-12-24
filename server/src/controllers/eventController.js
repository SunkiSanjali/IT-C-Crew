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

function getEvent(id, userId) {
  const event = database.prepare(`
    SELECT
      class_events.id,
      class_events.title,
      class_events.starts_at AS startsAt,
      class_events.venue,
      class_events.description,
      class_events.created_at AS createdAt,
      users.full_name AS createdBy,
      (SELECT COUNT(*) FROM event_registrations WHERE event_id = class_events.id) AS registrationCount,
      EXISTS (
        SELECT 1 FROM event_registrations
        WHERE event_registrations.event_id = class_events.id
          AND event_registrations.user_id = ?
      ) AS isRegistered
    FROM class_events
    JOIN users ON users.id = class_events.created_by
    WHERE class_events.id = ?
  `).get(userId, id);
  return event ? { ...event, isRegistered: Boolean(event.isRegistered) } : null;
}

export function listEvents(request, response) {
  const status = typeof request.query.status === 'string' ? request.query.status : 'upcoming';
  if (!['upcoming', 'past', 'all'].includes(status)) {
    return response.status(400).json({ error: 'Choose upcoming, past, or all events.' });
  }

  const clauses = [];
  const values = [request.user.id];
  if (status === 'upcoming') {
    clauses.push('class_events.starts_at >= ?');
    values.push(new Date().toISOString());
  } else if (status === 'past') {
    clauses.push('class_events.starts_at < ?');
    values.push(new Date().toISOString());
  }

  const rows = database.prepare(`
    SELECT
      class_events.id,
      class_events.title,
      class_events.starts_at AS startsAt,
      class_events.venue,
      class_events.description,
      class_events.created_at AS createdAt,
      users.full_name AS createdBy,
      (SELECT COUNT(*) FROM event_registrations WHERE event_id = class_events.id) AS registrationCount,
      EXISTS (
        SELECT 1 FROM event_registrations
        WHERE event_registrations.event_id = class_events.id
          AND event_registrations.user_id = ?
      ) AS isRegistered
    FROM class_events
    JOIN users ON users.id = class_events.created_by
    ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
    ORDER BY class_events.starts_at ${status === 'past' ? 'DESC' : 'ASC'}, class_events.id DESC
    LIMIT 200
  `).all(...values);

  return response.json({
    events: rows.map((event) => ({ ...event, isRegistered: Boolean(event.isRegistered) })),
  });
}

export function createEvent(request, response) {
  const title = readText(request.body?.title);
  const startsAt = parseDate(request.body?.startsAt);
  const venue = readText(request.body?.venue);
  const description = readText(request.body?.description);
  const fields = {};
  if (title.length < 3 || title.length > 120) fields.title = 'Enter a title between 3 and 120 characters.';
  if (!startsAt) fields.startsAt = 'Choose a valid event date and time.';
  if (venue.length < 2 || venue.length > 120) fields.venue = 'Enter a venue between 2 and 120 characters.';
  if (!description || description.length > 2000) fields.description = 'Enter a description up to 2,000 characters.';
  if (Object.keys(fields).length) {
    return response.status(400).json({ error: 'Please correct the event details.', fields });
  }

  const result = database.prepare(`
    INSERT INTO class_events (title, starts_at, venue, description, created_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(title, startsAt, venue, description, request.user.id);
  return response.status(201).json({
    event: getEvent(Number(result.lastInsertRowid), request.user.id),
  });
}

export function updateEvent(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Event id is invalid.' });
  if (!database.prepare('SELECT id FROM class_events WHERE id = ?').get(id)) {
    return response.status(404).json({ error: 'Event was not found.' });
  }
  const title = readText(request.body?.title);
  const startsAt = parseDate(request.body?.startsAt);
  const venue = readText(request.body?.venue);
  const description = readText(request.body?.description);
  const fields = {};
  if (title.length < 3 || title.length > 120) fields.title = 'Enter a title between 3 and 120 characters.';
  if (!startsAt) fields.startsAt = 'Choose a valid event date and time.';
  if (venue.length < 2 || venue.length > 120) fields.venue = 'Enter a venue between 2 and 120 characters.';
  if (!description || description.length > 2000) fields.description = 'Enter a description up to 2,000 characters.';
  if (Object.keys(fields).length) {
    return response.status(400).json({ error: 'Please correct the event details.', fields });
  }
  database.prepare(`
    UPDATE class_events SET title = ?, starts_at = ?, venue = ?, description = ?
    WHERE id = ?
  `).run(title, startsAt, venue, description, id);
  return response.json({ event: getEvent(id, request.user.id) });
}

export function deleteEvent(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Event id is invalid.' });
  const result = database.prepare('DELETE FROM class_events WHERE id = ?').run(id);
  if (!result.changes) return response.status(404).json({ error: 'Event was not found.' });
  return response.json({ deleted: true });
}

export function setEventRegistration(request, response) {
  const id = parseId(request.params.id);
  if (!id) return response.status(400).json({ error: 'Event id is invalid.' });
  if (typeof request.body?.registered !== 'boolean') {
    return response.status(400).json({ error: 'Registration status must be true or false.' });
  }

  const event = database.prepare('SELECT starts_at AS startsAt FROM class_events WHERE id = ?').get(id);
  if (!event) return response.status(404).json({ error: 'Event was not found.' });
  if (request.body.registered && Date.parse(event.startsAt) <= Date.now()) {
    return response.status(409).json({ error: 'Registration is closed for past events.' });
  }

  if (request.body.registered) {
    database.prepare(`
      INSERT OR IGNORE INTO event_registrations (event_id, user_id)
      VALUES (?, ?)
    `).run(id, request.user.id);
  } else {
    database.prepare(`
      DELETE FROM event_registrations
      WHERE event_id = ? AND user_id = ?
    `).run(id, request.user.id);
  }
  return response.json({ event: getEvent(id, request.user.id) });
}

function collectPolls(rows, userId) {
  if (!rows.length) return [];
  const ids = rows.map(({ id }) => id);
  const placeholders = ids.map(() => '?').join(', ');
  const options = database.prepare(`
    SELECT
      class_poll_options.id,
      class_poll_options.poll_id AS pollId,
      class_poll_options.label,
      COUNT(class_poll_votes.user_id) AS votes
    FROM class_poll_options
    LEFT JOIN class_poll_votes
      ON class_poll_votes.option_id = class_poll_options.id
      AND class_poll_votes.poll_id = class_poll_options.poll_id
    WHERE class_poll_options.poll_id IN (${placeholders})
    GROUP BY class_poll_options.id
    ORDER BY class_poll_options.id
  `).all(...ids);
  const userVotes = database.prepare(`
    SELECT poll_id AS pollId, option_id AS optionId
    FROM class_poll_votes
    WHERE user_id = ? AND poll_id IN (${placeholders})
  `).all(userId, ...ids);
  const votesByPoll = new Map(userVotes.map(({ pollId, optionId }) => [pollId, optionId]));
  const optionsByPoll = new Map();
  for (const option of options) {
    if (!optionsByPoll.has(option.pollId)) optionsByPoll.set(option.pollId, []);
    optionsByPoll.get(option.pollId).push(option);
  }

  return rows.map((poll) => {
    const pollOptions = optionsByPoll.get(poll.id) || [];
    const totalVotes = pollOptions.reduce((sum, option) => sum + option.votes, 0);
    return {
      ...poll,
      totalVotes,
      votedOptionId: votesByPoll.get(poll.id) || null,
      options: pollOptions.map((option) => ({
        id: option.id,
        label: option.label,
        votes: option.votes,
        percentage: totalVotes ? Math.round((option.votes / totalVotes) * 100) : 0,
      })),
    };
  });
}

export function listPolls(request, response) {
  const rows = database.prepare(`
    SELECT
      class_polls.id,
      class_polls.question,
      class_polls.created_at AS createdAt,
      users.full_name AS createdBy
    FROM class_polls
    JOIN users ON users.id = class_polls.created_by
    ORDER BY class_polls.created_at DESC, class_polls.id DESC
    LIMIT 100
  `).all();
  return response.json({ polls: collectPolls(rows, request.user.id) });
}

export function createPoll(request, response) {
  const question = readText(request.body?.question);
  const options = Array.isArray(request.body?.options)
    ? request.body.options.map(readText)
    : [];
  const fields = {};
  if (question.length < 5 || question.length > 240) fields.question = 'Enter a question between 5 and 240 characters.';
  if (options.length < 2 || options.length > 6) fields.options = 'Provide between 2 and 6 choices.';
  else if (options.some((option) => option.length < 1 || option.length > 80)) {
    fields.options = 'Each choice must contain 1 to 80 characters.';
  } else if (new Set(options.map((option) => option.toLocaleLowerCase())).size !== options.length) {
    fields.options = 'Poll choices must be unique.';
  }
  if (Object.keys(fields).length) {
    return response.status(400).json({ error: 'Please correct the poll details.', fields });
  }

  const create = database.transaction(() => {
    const result = database.prepare('INSERT INTO class_polls (question, created_by) VALUES (?, ?)')
      .run(question, request.user.id);
    const pollId = Number(result.lastInsertRowid);
    const insertOption = database.prepare('INSERT INTO class_poll_options (poll_id, label) VALUES (?, ?)');
    for (const option of options) insertOption.run(pollId, option);
    return pollId;
  });
  const pollId = create();
  const poll = collectPolls(database.prepare(`
    SELECT class_polls.id, class_polls.question, class_polls.created_at AS createdAt,
      users.full_name AS createdBy
    FROM class_polls
    JOIN users ON users.id = class_polls.created_by
    WHERE class_polls.id = ?
  `).all(pollId), request.user.id)[0];
  return response.status(201).json({ poll });
}

export function castPollVote(request, response) {
  const pollId = parseId(request.params.id);
  const optionId = Number.isSafeInteger(request.body?.optionId) && request.body.optionId > 0
    ? request.body.optionId
    : null;
  if (!pollId) return response.status(400).json({ error: 'Poll id is invalid.' });
  if (!optionId) return response.status(400).json({ error: 'Choose a valid poll option.' });

  const poll = database.prepare('SELECT id FROM class_polls WHERE id = ?').get(pollId);
  if (!poll) return response.status(404).json({ error: 'Poll was not found.' });
  const option = database.prepare(`
    SELECT id FROM class_poll_options WHERE id = ? AND poll_id = ?
  `).get(optionId, pollId);
  if (!option) return response.status(400).json({ error: 'That choice does not belong to this poll.' });

  try {
    database.prepare(`
      INSERT INTO class_poll_votes (poll_id, user_id, option_id)
      VALUES (?, ?, ?)
    `).run(pollId, request.user.id, optionId);
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY' || error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return response.status(409).json({ error: 'You have already voted in this poll.' });
    }
    throw error;
  }

  const rows = database.prepare(`
    SELECT class_polls.id, class_polls.question, class_polls.created_at AS createdAt,
      users.full_name AS createdBy
    FROM class_polls
    JOIN users ON users.id = class_polls.created_by
    WHERE class_polls.id = ?
  `).all(pollId);
  return response.json({ poll: collectPolls(rows, request.user.id)[0] });
}

export function deletePoll(request, response) {
  const pollId = parseId(request.params.id);
  if (!pollId) return response.status(400).json({ error: 'Poll id is invalid.' });
  const result = database.prepare('DELETE FROM class_polls WHERE id = ?').run(pollId);
  if (!result.changes) return response.status(404).json({ error: 'Poll was not found.' });
  return response.json({ deleted: true });
}
