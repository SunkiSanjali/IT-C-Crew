import 'dotenv/config';
import database from '../database/connection.js';

const adminEmail = process.argv[2] || process.env.SEED_ADMIN_EMAIL;
if (!adminEmail) {
  throw new Error('Provide an existing admin email: npm run seed:demo -w server -- admin@college.edu');
}

const admin = database.prepare(`
  SELECT id, role FROM users WHERE email = ? COLLATE NOCASE
`).get(adminEmail.trim());
if (!admin || admin.role !== 'admin') {
  throw new Error('Demo seeding requires an existing administrator account.');
}

const futureDate = (days, hour) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

const seed = database.transaction(() => {
  const insertIfMissing = (table, keyColumn, keyValue, sql, values) => {
    if (database.prepare(`SELECT 1 FROM ${table} WHERE ${keyColumn} = ?`).get(keyValue)) return;
    database.prepare(sql).run(...values);
  };

  insertIfMissing('announcements', 'title', 'Welcome to the IT-C class space', `
    INSERT INTO announcements (title, body, category, is_pinned, created_by)
    VALUES (?, ?, 'class_update', 1, ?)
  `, [
    'Welcome to the IT-C class space',
    'Use this space to keep up with class updates, share useful study materials, and help each other learn.',
    admin.id,
  ]);
  insertIfMissing('announcements', 'title', 'Lab preparation reminder', `
    INSERT INTO announcements (title, body, category, is_pinned, created_by)
    VALUES (?, ?, 'academic', 0, ?)
  `, [
    'Lab preparation reminder',
    'Please review the current lab instructions before your next session and bring your completed record.',
    admin.id,
  ]);

  insertIfMissing('assignments', 'title', 'Relational database design exercise', `
    INSERT INTO assignments (title, subject, description, deadline_at, created_by)
    VALUES (?, ?, ?, ?, ?)
  `, [
    'Relational database design exercise',
    'Database Management Systems',
    'Normalize the supplied schema and briefly explain the normal forms you applied.',
    futureDate(5, 23),
    admin.id,
  ]);
  insertIfMissing('assignments', 'title', 'Process scheduling worksheet', `
    INSERT INTO assignments (title, subject, description, deadline_at, created_by)
    VALUES (?, ?, ?, ?, ?)
  `, [
    'Process scheduling worksheet',
    'Operating Systems',
    'Compare the scheduling algorithms discussed in this unit using a worked example.',
    futureDate(9, 23),
    admin.id,
  ]);

  insertIfMissing('class_events', 'title', 'IT-C peer study circle', `
    INSERT INTO class_events (title, starts_at, venue, description, created_by)
    VALUES (?, ?, ?, ?, ?)
  `, [
    'IT-C peer study circle',
    futureDate(7, 15),
    'Seminar Hall',
    'Bring a topic you would like to review and study with classmates.',
    admin.id,
  ]);

  const pollQuestion = 'Which topic should the next peer study circle focus on?';
  if (!database.prepare('SELECT 1 FROM class_polls WHERE question = ?').get(pollQuestion)) {
    const result = database.prepare('INSERT INTO class_polls (question, created_by) VALUES (?, ?)').run(pollQuestion, admin.id);
    const pollId = Number(result.lastInsertRowid);
    database.prepare('INSERT INTO class_poll_options (poll_id, label) VALUES (?, ?)').run(pollId, 'Data structures');
    database.prepare('INSERT INTO class_poll_options (poll_id, label) VALUES (?, ?)').run(pollId, 'Database systems');
    database.prepare('INSERT INTO class_poll_options (poll_id, label) VALUES (?, ?)').run(pollId, 'Operating systems');
  }

  insertIfMissing('discussion_posts', 'title', 'What is your approach to revising data structures?', `
    INSERT INTO discussion_posts (title, subject, body, created_by)
    VALUES (?, ?, ?, ?)
  `, [
    'What is your approach to revising data structures?',
    'Data Structures',
    'I am organizing revision notes by operation and complexity. What methods are working well for everyone else?',
    admin.id,
  ]);

  insertIfMissing('placement_resources', 'title', 'MDN JavaScript guide', `
    INSERT INTO placement_resources (title, category, description, resource_url, created_by)
    VALUES (?, 'coding', ?, ?, ?)
  `, [
    'MDN JavaScript guide',
    'A reference and learning guide for JavaScript fundamentals and web development.',
    'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
    admin.id,
  ]);
});

seed();
console.log(`Demo data is ready (administrator: ${adminEmail.trim()}).`);
