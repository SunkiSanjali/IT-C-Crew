import 'dotenv/config';
import database from '../database/connection.js';

const email = process.argv[2]?.trim().toLowerCase();

if (!email || process.argv.length > 3) {
  console.error('Usage: npm run promote-admin -- <registered-email>');
  database.close();
  process.exitCode = 1;
} else {
  const result = database.prepare(`
    UPDATE users
    SET role = 'admin'
    WHERE email = ?
  `).run(email);

  if (result.changes === 0) {
    console.error('No registered account was found for that email.');
    process.exitCode = 1;
  } else {
    console.log('Admin role granted. Reload the app or sign in again to refresh the displayed role.');
  }
  database.close();
}
