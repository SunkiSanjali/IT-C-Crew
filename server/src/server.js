import 'dotenv/config';
import app from './app.js';
import { getJwtSecret } from './config/auth.js';

getJwtSecret();
const port = Number(process.env.PORT) || 5000;

app.listen(port, () => {
  console.log(`IT-C Crew API listening on http://localhost:${port}`);
});
