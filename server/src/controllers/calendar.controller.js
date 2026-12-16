import {calendarClient,calendarCredentials} from '../config/calendar.js';

const NOT_SET='Google Calendar belum dikonfigurasi. Isi GOOGLE_CALENDAR_ID serta GOOGLE_SERVICE_ACCOUNT_FILE (atau GOOGLE_CLIENT_EMAIL + GOOGLE_PRIVATE_KEY) pada server/.env, lalu jalankan ulang server.';

/** Terjemahkan error Google menjadi petunjuk yang bisa ditindaklanjuti petugas. */
export function explainCalendarError(err,email){
  const status=err?.code||err?.response?.status;
  const text=`${err?.message||''} ${JSON.stringify(err?.response?.data||'')}`;
  if(/invalid_grant|DECODER|PEM|private key|invalid_client/i.test(text))return 'Kunci Service Account tidak valid. Gunakan file JSON asli dari Google Cloud (jangan diubah), atau salin ulang private_key lengkap.';
  if(status===404)return `Kalender tidak ditemukan. Pastikan GOOGLE_CALENDAR_ID benar dan kalender dibagikan ke ${email||'email Service Account'} (izin "Lihat semua detail acara").`;
  if(status===403||/accessNotConfigured|has not been used|disabled/i.test(text))return 'Akses ditolak. Aktifkan "Google Calendar API" di project Google Cloud Anda, dan pastikan kalender dibagikan ke Service Account.';
  if(status===401)return 'Autentikasi Google gagal. Periksa kredensial Service Account.';
  return 'Gagal membaca Google Calendar. Periksa koneksi internet dan konfigurasi di server/.env.';
}

export async function listEvents(req,res){
 const calendar=calendarClient();
 if(!calendar||!process.env.GOOGLE_CALENDAR_ID)return res.json({events:[],connected:false,message:NOT_SET});
 try{
  const from=new Date();from.setHours(0,0,0,0); // sejak awal hari ini, agar agenda yang sedang berlangsung tetap tampil
  const {data}=await calendar.events.list({calendarId:process.env.GOOGLE_CALENDAR_ID.trim(),timeMin:from.toISOString(),maxResults:25,singleEvents:true,orderBy:'startTime'});
  return res.json({connected:true,message:'',events:(data.items||[]).filter(e=>e.status!=='cancelled').map(e=>({id:e.id,title:e.summary||'Agenda tanpa judul',start:e.start?.dateTime||e.start?.date,end:e.end?.dateTime||e.end?.date,location:e.location||'',description:e.description||'',htmlLink:e.htmlLink||''}))});
 }catch(err){
  console.error('Google Calendar read failed:',err.code||'',err.message||err);
  return res.status(502).json({connected:false,events:[],message:explainCalendarError(err,calendarCredentials()?.email)});
 }
}
