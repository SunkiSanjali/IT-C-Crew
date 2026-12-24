import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

let server;
let database;
let baseUrl;
let temporaryDirectory;
let uploadDirectory;

before(async () => {
  temporaryDirectory = mkdtempSync(join(tmpdir(), 'itc-connect-study-'));
  uploadDirectory = join(temporaryDirectory, 'uploads');
  process.env.DATABASE_PATH = join(temporaryDirectory, 'study.sqlite');
  process.env.UPLOAD_DIR = uploadDirectory;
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

function cookieFrom(response) {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith('itc_session='));
  assert.ok(cookie);
  return cookie.split(';', 1)[0];
}

async function register(email, rollNumber) {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: process.env.CLIENT_URL,
    },
    body: JSON.stringify({
      fullName: email.startsWith('admin') ? 'Study Admin' : 'Study Student',
      email,
      rollNumber,
      password: 'VeryStrongStudyPass!42',
    }),
  });
  assert.equal(response.status, 201);
  return cookieFrom(response);
}

async function uploadResource(cookie, {
  title = 'Unit One Revision Notes',
  subject = 'Operating Systems',
  unit = 'Unit 1',
  filename = 'unit-one.pdf',
  mimeType = 'application/pdf',
  contents = Buffer.from('%PDF-1.7\nStudy notes\n'),
} = {}) {
  const form = new FormData();
  form.append('title', title);
  form.append('subject', subject);
  form.append('unit', unit);
  form.append('file', new Blob([contents], { type: mimeType }), filename);
  return fetch(`${baseUrl}/api/study-hub/resources`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: form,
  });
}

test('Study Hub upload, filtering, bookmarks, downloads, and student-only uploads', async () => {
  const studentCookie = await register('study.student@college.example', '26IT201');

  const anonymousList = await fetch(`${baseUrl}/api/study-hub/resources`);
  assert.equal(anonymousList.status, 401);

  const uploadResponse = await uploadResource(studentCookie);
  assert.equal(uploadResponse.status, 201);
  const { resource } = await uploadResponse.json();
  assert.equal(resource.title, 'Unit One Revision Notes');
  assert.equal(resource.subject, 'Operating Systems');
  assert.equal(resource.unit, 'Unit 1');
  assert.equal(resource.fileType, 'pdf');
  assert.equal(resource.uploader, 'Study Student');
  assert.equal(resource.isBookmarked, false);

  const additionalFormats = [
    {
      title: 'Unit One Handout',
      filename: 'unit-one.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      contents: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]),
      fileType: 'docx',
    },
    {
      title: 'Unit One Lecture Slides',
      filename: 'unit-one.pptx',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      contents: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]),
      fileType: 'pptx',
    },
    {
      title: 'Subnetting Reference Image',
      filename: 'subnetting.png',
      mimeType: 'image/png',
      contents: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      fileType: 'image',
    },
  ];
  for (const format of additionalFormats) {
    const response = await uploadResource(studentCookie, format);
    assert.equal(response.status, 201);
    assert.equal((await response.json()).resource.fileType, format.fileType);
  }

  const subjectsResponse = await fetch(`${baseUrl}/api/study-hub/subjects`, {
    headers: { Cookie: studentCookie },
  });
  assert.deepEqual((await subjectsResponse.json()).subjects, ['Operating Systems']);

  const filteredResponse = await fetch(`${baseUrl}/api/study-hub/resources?q=revision&subject=operating%20systems&fileType=pdf`, {
    headers: { Cookie: studentCookie },
  });
  const filtered = await filteredResponse.json();
  assert.equal(filteredResponse.status, 200);
  assert.equal(filtered.resources.length, 1);
  assert.equal(filtered.resources[0].id, resource.id);

  const downloadResponse = await fetch(`${baseUrl}${resource.downloadUrl}`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal(downloadResponse.status, 200);
  assert.match(downloadResponse.headers.get('content-disposition'), /attachment/i);
  assert.equal(downloadResponse.headers.get('content-type'), 'application/pdf');
  assert.match(Buffer.from(await downloadResponse.arrayBuffer()).toString('ascii'), /^%PDF-/);

  const bookmarkResponse = await fetch(`${baseUrl}/api/study-hub/resources/${resource.id}/bookmark`, {
    method: 'PUT',
    headers: { Cookie: studentCookie },
  });
  assert.deepEqual(await bookmarkResponse.json(), { bookmarked: true });
  const savedResponse = await fetch(`${baseUrl}/api/study-hub/resources?bookmarkedOnly=true`, {
    headers: { Cookie: studentCookie },
  });
  const saved = await savedResponse.json();
  assert.equal(saved.resources.length, 1);
  assert.equal(saved.resources[0].isBookmarked, true);

  const removeBookmarkResponse = await fetch(`${baseUrl}/api/study-hub/resources/${resource.id}/bookmark`, {
    method: 'DELETE',
    headers: { Cookie: studentCookie },
  });
  assert.deepEqual(await removeBookmarkResponse.json(), { bookmarked: false });

  const invalidSignature = await uploadResource(studentCookie, {
    title: 'Invalid PDF',
    filename: 'invalid.pdf',
    contents: Buffer.from('not a PDF'),
  });
  assert.equal(invalidSignature.status, 400);

  const invalidExtension = await uploadResource(studentCookie, {
    title: 'Unsupported file',
    filename: 'malware.exe',
    mimeType: 'application/octet-stream',
    contents: Buffer.from('not an allowed file'),
  });
  assert.equal(invalidExtension.status, 400);

  const oversized = await uploadResource(studentCookie, {
    title: 'Oversized PDF',
    filename: 'large.pdf',
    contents: Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(20 * 1024 * 1024)]),
  });
  assert.equal(oversized.status, 413);
  const storedFiles = database.prepare('SELECT stored_name FROM study_resources ORDER BY stored_name').all().map(({ stored_name }) => stored_name);
  assert.deepEqual(readdirSync(uploadDirectory).sort(), storedFiles.sort());

  const adminCookie = await register('admin.study@college.example', '26IT202');
  database.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run('admin.study@college.example');
  const adminUpload = await uploadResource(adminCookie, { title: 'Admin upload' });
  assert.equal(adminUpload.status, 403);

  const adminBookmark = await fetch(`${baseUrl}/api/study-hub/resources/${resource.id}/bookmark`, {
    method: 'PUT',
    headers: { Cookie: adminCookie },
  });
  assert.deepEqual(await adminBookmark.json(), { bookmarked: true });
  const studentResources = await fetch(`${baseUrl}/api/study-hub/resources`, {
    headers: { Cookie: studentCookie },
  });
  assert.equal((await studentResources.json()).resources.find((item) => item.id === resource.id).isBookmarked, false);

  const adminDownload = await fetch(`${baseUrl}${resource.downloadUrl}`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(adminDownload.status, 200);
});
