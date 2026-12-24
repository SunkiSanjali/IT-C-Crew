import database from '../database/connection.js';

export function getHealth(_request, response) {
  database.prepare('SELECT 1').get();
  response.json({
    status: 'ok',
    service: 'it-c-connect-api',
    database: 'connected',
    timestamp: new Date().toISOString(),
  });
}
