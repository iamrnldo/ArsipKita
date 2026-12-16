import fs from 'node:fs';
import path from 'node:path';
import { google } from 'googleapis';

/** Kredensial Service Account: dari file JSON (disarankan) atau dari GOOGLE_CLIENT_EMAIL + GOOGLE_PRIVATE_KEY. */
export function calendarCredentials() {
  const file = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
  if (file) {
    try {
      const j = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
      if (j.client_email && j.private_key) return { email: j.client_email, key: j.private_key };
      console.error('GOOGLE_SERVICE_ACCOUNT_FILE tidak berisi client_email/private_key.');
    } catch (err) {
      console.error('Gagal membaca GOOGLE_SERVICE_ACCOUNT_FILE:', err.message);
    }
    return null;
  }
  const email = (process.env.GOOGLE_CLIENT_EMAIL || '').trim();
  let key = (process.env.GOOGLE_PRIVATE_KEY || '').trim();
  if (!email || !key) return null;
  key = key.replace(/^["']|["']$/g, '').replace(/\\n/g, '\n'); // tahan terhadap tanda kutip dan \n literal
  return { email, key };
}

export function calendarClient() {
  const c = calendarCredentials();
  if (!c) return null;
  const auth = new google.auth.JWT({ email: c.email, key: c.key, scopes: ['https://www.googleapis.com/auth/calendar.readonly'] });
  return google.calendar({ version: 'v3', auth });
}
