import database from '../database/connection.js';

function parseSkills(value) {
  if (!Array.isArray(value) || value.length > 12) return null;
  const skills = value.map((skill) => typeof skill === 'string' ? skill.trim() : '');
  if (skills.some((skill) => skill.length < 2 || skill.length > 32)) return null;
  if (new Set(skills.map((skill) => skill.toLocaleLowerCase())).size !== skills.length) return null;
  return skills;
}

function profileForUser(userId) {
  const profile = database.prepare(`
    SELECT users.id, users.full_name AS fullName, users.roll_number AS rollNumber,
      users.email, student_profiles.bio, student_profiles.skills,
      student_profiles.updated_at AS updatedAt
    FROM users
    JOIN student_profiles ON student_profiles.user_id = users.id
    WHERE users.id = ?
  `).get(userId);
  if (!profile) return null;
  return { ...profile, skills: JSON.parse(profile.skills) };
}

export function listClassmates(request, response) {
  const query = typeof request.query.q === 'string' ? request.query.q.trim() : '';
  if (query.length > 100) return response.status(400).json({ error: 'Search text is too long.' });
  const term = `%${query}%`;
  const rows = database.prepare(`
    SELECT users.id, users.full_name AS fullName, users.roll_number AS rollNumber,
      student_profiles.bio, student_profiles.skills,
      student_profiles.updated_at AS updatedAt
    FROM users
    JOIN student_profiles ON student_profiles.user_id = users.id
    WHERE users.role = 'student' AND users.approval_status = 'approved'
      AND (? = '' OR users.full_name LIKE ? COLLATE NOCASE
        OR users.roll_number LIKE ? COLLATE NOCASE
        OR student_profiles.bio LIKE ? COLLATE NOCASE
        OR student_profiles.skills LIKE ? COLLATE NOCASE)
    ORDER BY users.full_name COLLATE NOCASE
    LIMIT 200
  `).all(query, term, term, term, term);
  return response.json({ classmates: rows.map((row) => ({ ...row, skills: JSON.parse(row.skills) })) });
}

export function getMyProfile(request, response) {
  return response.json({ profile: profileForUser(request.user.id) });
}

export function updateMyProfile(request, response) {
  const bio = typeof request.body?.bio === 'string' ? request.body.bio.trim() : '';
  const skills = parseSkills(request.body?.skills);
  const fields = {};
  if (bio.length > 500) fields.bio = 'Keep your introduction under 500 characters.';
  if (!skills) fields.skills = 'Add up to 12 unique skills, each 2 to 32 characters.';
  if (Object.keys(fields).length) {
    return response.status(400).json({ error: 'Please correct your profile details.', fields });
  }

  database.prepare(`
    INSERT INTO student_profiles (user_id, bio, skills, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      bio = excluded.bio,
      skills = excluded.skills,
      updated_at = CURRENT_TIMESTAMP
  `).run(request.user.id, bio, JSON.stringify(skills));
  return response.json({ profile: profileForUser(request.user.id) });
}
