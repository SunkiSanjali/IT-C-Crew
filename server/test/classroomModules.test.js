import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

let server;
let database;
let baseUrl;
let temporaryDirectory;

before(async () => {
  temporaryDirectory = mkdtempSync(join(tmpdir(), 'itc-connect-classroom-'));
  process.env.DATABASE_PATH = join(temporaryDirectory, 'classroom.sqlite');
  process.env.UPLOAD_DIR = join(temporaryDirectory, 'uploads');
  process.env.JWT_SECRET = randomBytes(48).toString('base64url');
  process.env.CLIENT_URL = 'http://localhost:5173';

  const [{ default: app }, { default: connection }] = await Promise.all([
    import('../src/app.js'),
    import('../src/database/connection.js'),
  ]);
  database = connection;
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  if (database && database.open) database.close();
  if (temporaryDirectory) rmSync(temporaryDirectory, { recursive: true, force: true });
});

async function request(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  return fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function register(email, rollNumber) {
  const response = await request('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: email.startsWith('admin') ? 'Class Administrator' : 'Class Student',
      email,
      rollNumber,
      password: 'StrongClassroomPass!42',
    },
  });
  assert.equal(response.status, 201);
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith('itc_session='));
  assert.ok(cookie);
  return cookie.split(';', 1)[0];
}

test('assignment permissions, personal completion, events registration, and poll voting', async () => {
  const adminCookie = await register('admin.class@college.example', '27IT001');
  const firstStudentCookie = await register('student.one@college.example', '27IT002');
  const secondStudentCookie = await register('student.two@college.example', '27IT003');
  database.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run('admin.class@college.example');

  assert.equal((await request('/api/assignments')).status, 401);
  const assignmentDetails = {
    title: 'Relational Design Worksheet',
    subject: 'Database Management Systems',
    description: 'Normalize the supplied schema and explain each normal form.',
    deadlineAt: '2027-01-15T12:00:00+05:30',
  };
  assert.equal((await request('/api/assignments', {
    method: 'POST',
    body: assignmentDetails,
    cookie: firstStudentCookie,
  })).status, 403);

  const invalidAssignment = await request('/api/assignments', {
    method: 'POST',
    body: { ...assignmentDetails, deadlineAt: 'not-a-date' },
    cookie: adminCookie,
  });
  assert.equal(invalidAssignment.status, 400);

  const createAssignmentResponse = await request('/api/assignments', {
    method: 'POST',
    body: assignmentDetails,
    cookie: adminCookie,
  });
  assert.equal(createAssignmentResponse.status, 201);
  const { assignment } = await createAssignmentResponse.json();
  assert.equal(assignment.isCompleted, false);
  assert.equal(assignment.createdBy, 'Class Administrator');

  const subjectsResponse = await request('/api/assignments/subjects', { cookie: firstStudentCookie });
  assert.deepEqual((await subjectsResponse.json()).subjects, ['Database Management Systems']);
  const filteredAssignments = await request('/api/assignments?subject=database%20management%20systems', {
    cookie: firstStudentCookie,
  });
  assert.equal((await filteredAssignments.json()).assignments[0].id, assignment.id);

  const completionResponse = await request(`/api/assignments/${assignment.id}/completion`, {
    method: 'PUT',
    body: { completed: true },
    cookie: firstStudentCookie,
  });
  assert.equal((await completionResponse.json()).assignment.isCompleted, true);
  const completedList = await request('/api/assignments?status=completed', { cookie: firstStudentCookie });
  assert.equal((await completedList.json()).assignments.length, 1);
  const otherStudentList = await request('/api/assignments', { cookie: secondStudentCookie });
  assert.equal((await otherStudentList.json()).assignments[0].isCompleted, false);
  const undoCompletion = await request(`/api/assignments/${assignment.id}/completion`, {
    method: 'PUT',
    body: { completed: false },
    cookie: firstStudentCookie,
  });
  assert.equal((await undoCompletion.json()).assignment.isCompleted, false);

  const eventDetails = {
    title: 'Peer Study Circle',
    startsAt: '2027-02-01T10:00:00Z',
    venue: 'Seminar Hall',
    description: 'Bring your current questions and study with classmates.',
  };
  assert.equal((await request('/api/events', {
    method: 'POST',
    body: eventDetails,
    cookie: firstStudentCookie,
  })).status, 403);
  const createEventResponse = await request('/api/events', {
    method: 'POST',
    body: eventDetails,
    cookie: adminCookie,
  });
  assert.equal(createEventResponse.status, 201);
  const { event } = await createEventResponse.json();
  assert.equal(event.registrationCount, 0);

  const registerResponse = await request(`/api/events/${event.id}/registration`, {
    method: 'PUT',
    body: { registered: true },
    cookie: firstStudentCookie,
  });
  assert.equal((await registerResponse.json()).event.registrationCount, 1);
  const secondRegistration = await request(`/api/events/${event.id}/registration`, {
    method: 'PUT',
    body: { registered: true },
    cookie: secondStudentCookie,
  });
  assert.equal((await secondRegistration.json()).event.registrationCount, 2);
  const unregisterResponse = await request(`/api/events/${event.id}/registration`, {
    method: 'PUT',
    body: { registered: false },
    cookie: firstStudentCookie,
  });
  assert.equal((await unregisterResponse.json()).event.isRegistered, false);
  assert.equal((await request('/api/events?status=upcoming', { cookie: secondStudentCookie })).status, 200);

  const pollDetails = {
    question: 'Which day works best for the class meetup?',
    options: ['Friday afternoon', 'Saturday morning', 'Friday afternoon'],
  };
  assert.equal((await request('/api/events/polls', {
    method: 'POST',
    body: pollDetails,
    cookie: firstStudentCookie,
  })).status, 403);
  const invalidPoll = await request('/api/events/polls', {
    method: 'POST',
    body: pollDetails,
    cookie: adminCookie,
  });
  assert.equal(invalidPoll.status, 400);

  const createPollResponse = await request('/api/events/polls', {
    method: 'POST',
    body: { ...pollDetails, options: ['Friday afternoon', 'Saturday morning'] },
    cookie: adminCookie,
  });
  assert.equal(createPollResponse.status, 201);
  const { poll } = await createPollResponse.json();
  assert.equal(poll.totalVotes, 0);

  const firstVote = await request(`/api/events/polls/${poll.id}/votes`, {
    method: 'POST',
    body: { optionId: poll.options[0].id },
    cookie: firstStudentCookie,
  });
  const firstResults = (await firstVote.json()).poll;
  assert.equal(firstResults.totalVotes, 1);
  assert.equal(firstResults.votedOptionId, poll.options[0].id);
  assert.equal(firstResults.options[0].percentage, 100);

  const secondVote = await request(`/api/events/polls/${poll.id}/votes`, {
    method: 'POST',
    body: { optionId: poll.options[1].id },
    cookie: secondStudentCookie,
  });
  const results = (await secondVote.json()).poll;
  assert.equal(results.totalVotes, 2);
  assert.deepEqual(results.options.map((option) => option.percentage), [50, 50]);

  const duplicateVote = await request(`/api/events/polls/${poll.id}/votes`, {
    method: 'POST',
    body: { optionId: poll.options[1].id },
    cookie: firstStudentCookie,
  });
  assert.equal(duplicateVote.status, 409);

  const visiblePolls = await request('/api/events/polls', { cookie: secondStudentCookie });
  const studentPoll = (await visiblePolls.json()).polls[0];
  assert.equal(studentPoll.totalVotes, 2);
  assert.equal(studentPoll.votedOptionId, poll.options[1].id);
});
