// Uji koneksi Google Calendar:  npm run test-calendar
import 'dotenv/config';
import {calendarClient,calendarCredentials} from '../config/calendar.js';
import {explainCalendarError} from '../controllers/calendar.controller.js';

const c=calendarCredentials(),id=(process.env.GOOGLE_CALENDAR_ID||'').trim();
console.log('Service Account :',c?c.email:'(BELUM DIISI)');
console.log('Calendar ID     :',id||'(BELUM DIISI)');
if(!c||!id){console.error('\nLengkapi server/.env dulu (lihat docs/SETUP-GOOGLE-CALENDAR.md).');process.exit(1)}
try{
  const from=new Date();from.setHours(0,0,0,0);
  const {data}=await calendarClient().events.list({calendarId:id,timeMin:from.toISOString(),maxResults:5,singleEvents:true,orderBy:'startTime'});
  console.log(`\nBERHASIL. Kalender: "${data.summary}". Agenda mendatang: ${(data.items||[]).length}`);
  for(const e of data.items||[])console.log(' -',e.start?.dateTime||e.start?.date,'|',e.summary||'(tanpa judul)');
}catch(err){console.error('\nGAGAL:',explainCalendarError(err,c.email));console.error('Detail teknis:',err.message);process.exit(1)}
