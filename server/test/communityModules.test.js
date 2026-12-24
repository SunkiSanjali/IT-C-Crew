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
  temporaryDirectory = mkdtempSync(join(tmpdir(), 'itc-connect-community-'));
  process.env.DATABASE_PATH = join(temporaryDirectory, 'community.sqlite');
  process.env.UPLOAD_DIR = join(temporaryDirectory, 'study');
  process.env.GALLERY_UPLOAD_DIR = join(temporaryDirectory, 'gallery');
  process.env.JWT_SECRET = randomBytes(48).toString('base64url');
  process.env.CLIENT_URL = 'http://localhost:5173';
  process.env.REQUIRE_REGISTRATION_APPROVAL = 'true';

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

async function request(path, { method = 'GET', body, cookie, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
  if (cookie) requestHeaders.Cookie = cookie;
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function register(email, rollNumber) {
  return request('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: email.startsWith('admin') ? 'Class Administrator' : `Student ${rollNumber}`,
      email,
      rollNumber,
      password: 'StrongCommunityPass!42',
    },
  });
}

async function login(email) {
  const response = await request('/api/auth/login', {
    method: 'POST',
    body: { email, password: 'StrongCommunityPass!42' },
  });
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith('itc_session='));
  return { response, cookie: cookie?.split(';', 1)[0] };
}

async function uploadPhoto(cookie) {
  const form = new FormData();
  form.append('title', 'Tiny class photo');
  form.append('caption', 'A test image for private gallery routes.');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j79sAAAAASUVORK5CYII=', 'base64');
  form.append('photo', new Blob([png], { type: 'image/png' }), 'tiny.png');
  return fetch(`${baseUrl}/api/gallery`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form,
  });
}

test('approval flow, community modules, reporting, and admin permissions', async () => {
  const adminRegistration = await register('admin.community@college.example', '27IT101');
  assert.equal(adminRegistration.status, 202);
  const adminId = database.prepare('SELECT id FROM users WHERE email = ?').get('admin.community@college.example').id;
  database.prepare("UPDATE users SET role = 'admin', approval_status = 'approved' WHERE id = ?").run(adminId);
  const { response: adminLogin, cookie: adminCookie } = await login('admin.community@college.example');
  assert.equal(adminLogin.status, 200);
  assert.ok(adminCookie);

  const firstRegistration = await register('student.community1@college.example', '27IT102');
  assert.equal(firstRegistration.status, 202);
  const firstId = database.prepare('SELECT id FROM users WHERE email = ?').get('student.community1@college.example').id;
  const pendingLogin = await login('student.community1@college.example');
  assert.equal(pendingLogin.response.status, 403);
  assert.equal((await request('/api/admin/summary')).status, 401);
  assert.equal((await request('/api/admin/summary', { cookie: adminCookie })).status, 200);

  const approval = await request(`/api/admin/users/${firstId}/approval`, {
    method: 'PATCH',
    body: { status: 'approved' },
    cookie: adminCookie,
  });
  assert.equal((await approval.json()).user.approvalStatus, 'approved');
  const { response: firstLogin, cookie: firstCookie } = await login('student.community1@college.example');
  assert.equal(firstLogin.status, 200);
  assert.ok(firstCookie);

  const secondRegistration = await register('student.community2@college.example', '27IT103');
  assert.equal(secondRegistration.status, 202);
  const secondId = database.prepare('SELECT id FROM users WHERE email = ?').get('student.community2@college.example').id;
  await request(`/api/admin/users/${secondId}/approval`, {
    method: 'PATCH',
    body: { status: 'approved' },
    cookie: adminCookie,
  });
  const { response: secondLogin, cookie: secondCookie } = await login('student.community2@college.example');
  assert.equal(secondLogin.status, 200);

  const initialAnnouncements = await request('/api/announcements', { cookie: firstCookie });
  assert.equal((await initialAnnouncements.json()).announcements.length, 0);
  const studentAnnouncement = await request('/api/announcements', {
    method: 'POST',
    body: { title: 'Student notice', body: 'Not permitted.', category: 'general' },
    cookie: firstCookie,
  });
  assert.equal(studentAnnouncement.status, 403);
  const announcementResponse = await request('/api/announcements', {
    method: 'POST',
    body: { title: 'Lab schedule posted', body: 'Please check the updated schedule.', category: 'academic', isPinned: true },
    cookie: adminCookie,
  });
  assert.equal(announcementResponse.status, 201);
  const announcement = (await announcementResponse.json()).announcement;
  assert.equal(announcement.isPinned, true);
  const updatedAnnouncementResponse = await request(`/api/announcements/${announcement.id}`, {
    method: 'PUT',
    body: { ...announcement, body: 'The updated schedule is now available.', isPinned: false },
    cookie: adminCookie,
  });
  assert.equal((await updatedAnnouncementResponse.json()).announcement.isPinned, false);

  const assignmentDetails = {
    title: 'Systems design exercise',
    subject: 'Software Engineering',
    description: 'Sketch the architecture for a small campus service.',
    deadlineAt: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString(),
  };
  const studentAssignment = await request('/api/assignments', {
    method: 'POST',
    body: assignmentDetails,
    cookie: firstCookie,
  });
  assert.equal(studentAssignment.status, 403);
  const assignmentResponse = await request('/api/assignments', {
    method: 'POST',
    body: assignmentDetails,
    cookie: adminCookie,
  });
  assert.equal(assignmentResponse.status, 201);
  const assignment = (await assignmentResponse.json()).assignment;
  const assignmentUpdate = await request(`/api/assignments/${assignment.id}`, {
    method: 'PUT',
    body: { ...assignmentDetails, title: 'Updated systems design exercise' },
    cookie: adminCookie,
  });
  assert.equal((await assignmentUpdate.json()).assignment.title, 'Updated systems design exercise');

  const eventDetails = {
    title: 'Class project meetup',
    startsAt: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString(),
    venue: 'Innovation Lab',
    description: 'Bring your project ideas for a collaborative review.',
  };
  const eventResponse = await request('/api/events', {
    method: 'POST',
    body: eventDetails,
    cookie: adminCookie,
  });
  assert.equal(eventResponse.status, 201);
  const classEvent = (await eventResponse.json()).event;
  const eventUpdate = await request(`/api/events/${classEvent.id}`, {
    method: 'PUT',
    body: { ...eventDetails, title: 'Updated class project meetup' },
    cookie: adminCookie,
  });
  assert.equal((await eventUpdate.json()).event.title, 'Updated class project meetup');
  assert.equal((await request(`/api/events/${classEvent.id}`, { method: 'DELETE', cookie: adminCookie })).status, 200);
  assert.equal((await request(`/api/assignments/${assignment.id}`, { method: 'DELETE', cookie: adminCookie })).status, 200);

  const profileResponse = await request('/api/classmates/profile', { cookie: firstCookie });
  assert.equal((await profileResponse.json()).profile.fullName, 'Student 27IT102');
  const savedProfileResponse = await request('/api/classmates/profile', {
    method: 'PUT',
    body: { bio: 'Interested in web development and open source.', skills: ['JavaScript', 'UI design'] },
    cookie: firstCookie,
  });
  assert.equal((await savedProfileResponse.json()).profile.skills.length, 2);
  const classmates = await request('/api/classmates?q=JavaScript', { cookie: secondCookie });
  assert.equal((await classmates.json()).classmates[0].rollNumber, '27IT102');
  const invalidSkills = await request('/api/classmates/profile', {
    method: 'PUT',
    body: { bio: '', skills: ['JavaScript', 'javascript'] },
    cookie: firstCookie,
  });
  assert.equal(invalidSkills.status, 400);

  const discussionResponse = await request('/api/discussions', {
    method: 'POST',
    body: { title: 'How do I reason about recursion?', subject: 'Data Structures', body: 'I understand the base case but struggle to trace the call stack.' },
    cookie: firstCookie,
  });
  assert.equal(discussionResponse.status, 201);
  const post = (await discussionResponse.json()).post;
  assert.equal(post.reactionCount, 0);
  assert.equal(post.isReacted, false);
  assert.equal((await request(`/api/discussions/${post.id}/reaction`, {
    method: 'PUT',
    body: { reacted: true },
  })).status, 401);
  const firstReaction = await request(`/api/discussions/${post.id}/reaction`, {
    method: 'PUT',
    body: { reacted: true },
    cookie: secondCookie,
  });
  assert.deepEqual(await firstReaction.json(), { reactionCount: 1, isReacted: true });
  const duplicateReaction = await request(`/api/discussions/${post.id}/reaction`, {
    method: 'PUT',
    body: { reacted: true },
    cookie: secondCookie,
  });
  assert.deepEqual(await duplicateReaction.json(), { reactionCount: 1, isReacted: true });
  const invalidReaction = await request(`/api/discussions/${post.id}/reaction`, {
    method: 'PUT',
    body: { reacted: 'yes' },
    cookie: firstCookie,
  });
  assert.equal(invalidReaction.status, 400);
  const replyResponse = await request(`/api/discussions/${post.id}/replies`, {
    method: 'POST',
    body: { body: 'Try tracing a small input and write each stack frame down.' },
    cookie: secondCookie,
  });
  assert.equal(replyResponse.status, 201);
  const matchingDiscussions = await request('/api/discussions?q=recursion', { cookie: firstCookie });
  const matchingPost = (await matchingDiscussions.json()).posts[0];
  assert.equal(matchingPost.replies.length, 1);
  assert.equal(matchingPost.reactionCount, 1);
  assert.equal(matchingPost.isReacted, false);
  const removeReaction = await request(`/api/discussions/${post.id}/reaction`, {
    method: 'PUT',
    body: { reacted: false },
    cookie: secondCookie,
  });
  assert.deepEqual(await removeReaction.json(), { reactionCount: 0, isReacted: false });
  const ownReport = await request('/api/reports', {
    method: 'POST',
    body: { targetType: 'discussion_post', targetId: post.id, reason: 'other', details: '' },
    cookie: firstCookie,
  });
  assert.equal(ownReport.status, 400);
  const postReport = await request('/api/reports', {
    method: 'POST',
    body: { targetType: 'discussion_post', targetId: post.id, reason: 'inappropriate', details: 'Review the reported post.' },
    cookie: secondCookie,
  });
  assert.equal(postReport.status, 201);

  const photoUpload = await uploadPhoto(firstCookie);
  assert.equal(photoUpload.status, 201);
  const photo = (await photoUpload.json()).photo;
  const privatePhoto = await request(photo.fileUrl, { cookie: secondCookie });
  assert.equal(privatePhoto.status, 200);
  const anonymousPhoto = await request(photo.fileUrl);
  assert.equal(anonymousPhoto.status, 401);
  const photoReport = await request('/api/reports', {
    method: 'POST',
    body: { targetType: 'gallery_photo', targetId: photo.id, reason: 'other', details: '' },
    cookie: secondCookie,
  });
  assert.equal(photoReport.status, 201);

  const studentPlacement = await request('/api/placement', {
    method: 'POST',
    body: { title: 'Interview guide', category: 'interview', description: 'Useful practice guide.', resourceUrl: 'https://example.com/guide' },
    cookie: firstCookie,
  });
  assert.equal(studentPlacement.status, 403);
  const placementResponse = await request('/api/placement', {
    method: 'POST',
    body: { title: 'Interview guide', category: 'interview', description: 'Useful practice guide.', resourceUrl: 'https://example.com/guide' },
    cookie: adminCookie,
  });
  assert.equal(placementResponse.status, 201);
  const placement = (await placementResponse.json()).resource;
  const placementUpdate = await request(`/api/placement/${placement.id}`, {
    method: 'PUT',
    body: { ...placement, title: 'Interview preparation guide' },
    cookie: adminCookie,
  });
  assert.equal((await placementUpdate.json()).resource.title, 'Interview preparation guide');

  const dashboard = await request('/api/dashboard', { cookie: firstCookie });
  assert.equal(dashboard.status, 200);
  const dashboardData = await dashboard.json();
  assert.equal(dashboardData.announcements[0].id, announcement.id);
  assert.equal(dashboardData.stats.classmates, 2);
  assert.ok(dashboardData.activityFeed.some((item) => item.activityType === 'discussion' && item.title === post.title));
  assert.ok(dashboardData.activityFeed.some((item) => item.activityType === 'reply' && item.title === post.title));
  assert.equal(dashboardData.recentMemories[0].id, photo.id);
  assert.equal(dashboardData.recentMemories[0].fileUrl, `/api/gallery/${photo.id}/file`);
  assert.ok(dashboardData.leaderboard.some((student) => student.fullName === 'Student 27IT102' && student.contributionCount >= 1));
  assert.equal(dashboardData.resourceOfTheWeek, null);
  assert.equal((await request('/api/admin/content', { cookie: adminCookie })).status, 200);
  const adminReports = await request('/api/admin/reports', { cookie: adminCookie });
  const reports = (await adminReports.json()).reports;
  assert.equal(reports.length, 2);
  for (const report of reports) {
    const review = await request(`/api/admin/reports/${report.id}`, {
      method: 'PATCH',
      body: { decision: 'removed' },
      cookie: adminCookie,
    });
    assert.equal(review.status, 200);
  }
  const removedDiscussion = await request('/api/discussions', { cookie: firstCookie });
  assert.equal(removedDiscussion.status, 200);
  assert.deepEqual((await removedDiscussion.json()).posts, []);
  assert.equal((await request(`/api/gallery/${photo.id}/file`, { cookie: secondCookie })).status, 404);

  const rejected = await request(`/api/admin/users/${secondId}/approval`, {
    method: 'PATCH',
    body: { status: 'rejected' },
    cookie: adminCookie,
  });
  assert.equal(rejected.status, 200);
  assert.equal((await request('/api/auth/me', { cookie: secondCookie })).status, 401);
  assert.equal((await login('student.community2@college.example')).response.status, 403);
});
