import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';

let database;
let temporaryDirectory;
let serverDirectory;
let seedEnvironment;

before(async () => {
  temporaryDirectory = mkdtempSync(join(tmpdir(), 'itc-connect-seed-'));
  serverDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  process.env.DATABASE_PATH = join(temporaryDirectory, 'seed.sqlite');
  process.env.JWT_SECRET = 'test-secret-not-used-for-seeding-123456789';
  const { default: connection } = await import('../src/database/connection.js');
  database = connection;
  database.prepare(`
    INSERT INTO users (full_name, email, roll_number, password_hash, role)
    VALUES ('Seed Administrator', 'seed.admin@college.example', '27IT999', 'unused-test-hash', 'admin')
  `).run();
  seedEnvironment = { ...process.env, DATABASE_PATH: process.env.DATABASE_PATH };
});

after(async () => {
  if (database && database.open) database.close();
  if (temporaryDirectory) rmSync(temporaryDirectory, { recursive: true, force: true });
});

test('demo seed requires an administrator and is idempotent', () => {
  const script = join(serverDirectory, 'src', 'scripts', 'seedDemo.js');
  const invalidAdmin = spawnSync(process.execPath, [script, 'missing@college.example'], {
    cwd: serverDirectory,
    env: seedEnvironment,
    encoding: 'utf8',
  });
  assert.notEqual(invalidAdmin.status, 0);
  assert.match(invalidAdmin.stderr, /existing administrator account/);

  const firstRun = spawnSync(process.execPath, [script, 'seed.admin@college.example'], {
    cwd: serverDirectory,
    env: seedEnvironment,
    encoding: 'utf8',
  });
  assert.equal(firstRun.status, 0, firstRun.stderr);
  const secondRun = spawnSync(process.execPath, [script, 'seed.admin@college.example'], {
    cwd: serverDirectory,
    env: seedEnvironment,
    encoding: 'utf8',
  });
  assert.equal(secondRun.status, 0, secondRun.stderr);

  const counts = database.prepare(`
    SELECT
      (SELECT COUNT(*) FROM announcements) AS announcements,
      (SELECT COUNT(*) FROM assignments) AS assignments,
      (SELECT COUNT(*) FROM class_events) AS events,
      (SELECT COUNT(*) FROM class_polls) AS polls,
      (SELECT COUNT(*) FROM discussion_posts) AS discussions,
      (SELECT COUNT(*) FROM placement_resources) AS placementResources
  `).get();
  assert.deepEqual(counts, {
    announcements: 2,
    assignments: 2,
    events: 1,
    polls: 1,
    discussions: 1,
    placementResources: 1,
  });
});
