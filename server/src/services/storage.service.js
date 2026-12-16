import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pool} from '../config/database.js';

export const CHUNK_SIZE = 1024 * 1024;
export const MAX_FILE = Number(process.env.MAX_UPLOAD_BYTES || 26214400);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (status,message) => Object.assign(new Error(message),{status});
const idOf = value => { const id=String(value||'').replace(/^db:/,''); if(!uuid.test(id)) throw fail(400,'ID berkas tidak valid.'); return id; };
const localPath = name => path.resolve(process.env.UPLOAD_DIR || 'uploads',String(name));

export async function createUpload({filename,mime,size,owner}) {
  if(!owner) throw fail(401,'Silakan masuk untuk mengunggah berkas.');
  if(!Number.isSafeInteger(size)||size<1||size>MAX_FILE) throw fail(413,`Ukuran berkas harus 1 byte sampai ${Math.floor(MAX_FILE/1024/1024)} MB.`);
  const id=crypto.randomUUID(); const chunks=Math.ceil(size/CHUNK_SIZE);
  await pool.query('INSERT INTO file_uploads(id,owner_id,filename,mime_type,size,chunks) VALUES($1,$2,$3,$4,$5,$6)',[id,owner,path.basename(String(filename||'berkas')).slice(0,255),String(mime||'application/octet-stream').slice(0,255),size,chunks]);
  return {id,chunks,chunkSize:CHUNK_SIZE};
}

export async function uploadRecord(id,owner,status='ready') {
  const key=idOf(id); const {rows}=await pool.query('SELECT * FROM file_uploads WHERE id=$1',[key]); const row=rows[0];
  if(!row) throw fail(404,'Berkas tidak ditemukan.');
  if(owner && row.owner_id!==owner) throw fail(403,'Berkas ini bukan milik akun Anda.');
  if(status && row.status!==status) throw fail(409,'Berkas belum selesai diunggah.');
  return row;
}

export async function putChunk(id,index,data,owner) {
  const row=await uploadRecord(id,owner,'pending');
  if(!Number.isInteger(index)||index<0||index>=row.chunks) throw fail(400,'Nomor bagian berkas tidak valid.');
  if(!Buffer.isBuffer(data)||!data.length||data.length>CHUNK_SIZE) throw fail(413,'Bagian berkas terlalu besar.');
  const expected=Math.min(CHUNK_SIZE,row.size-index*CHUNK_SIZE);
  if(data.length!==expected) throw fail(400,'Ukuran bagian berkas tidak sesuai.');
  await pool.query('INSERT INTO file_chunks(upload_id,chunk_index,data) VALUES($1,$2,$3) ON DUPLICATE KEY UPDATE data=VALUES(data)',[row.id,index,data]);
}

export async function completeUpload(id,owner) {
  const row=await uploadRecord(id,owner,'pending');
  const {rows}=await pool.query('SELECT COUNT(*) AS n,COALESCE(SUM(OCTET_LENGTH(data)),0) AS bytes FROM file_chunks WHERE upload_id=$1',[row.id]);
  if(Number(rows[0].n)!==row.chunks||Number(rows[0].bytes)!==Number(row.size)) throw fail(400,'Berkas belum lengkap. Unggah semua bagian terlebih dahulu.');
  await pool.query("UPDATE file_uploads SET status='ready' WHERE id=$1",[row.id]);
  return {id:row.id,filename:row.filename,mime:row.mime_type,size:Number(row.size)};
}

export async function saveBuffer(file,owner) {
  if(!Buffer.isBuffer(file.buffer)) throw fail(400,'Berkas tidak dapat dibaca.');
  const upload=await createUpload({filename:file.originalname,mime:file.mimetype,size:file.size,owner});
  try { for(let i=0;i<upload.chunks;i++) await putChunk(upload.id,i,file.buffer.subarray(i*CHUNK_SIZE,(i+1)*CHUNK_SIZE),owner); await completeUpload(upload.id,owner); return `db:${upload.id}`; }
  catch(err){await deleteStored(`db:${upload.id}`).catch(()=>{});throw err;}
}

export async function readStored(name) {
  if(!String(name).startsWith('db:')) return fs.readFile(localPath(name));
  const row=await uploadRecord(name,null,'ready');
  const {rows}=await pool.query('SELECT data FROM file_chunks WHERE upload_id=$1 ORDER BY chunk_index',[row.id]);
  if(rows.length!==row.chunks) throw fail(404,'Sebagian berkas tidak ditemukan.');
  return Buffer.concat(rows.map(r=>Buffer.isBuffer(r.data)?r.data:Buffer.from(r.data)));
}

export async function deleteStored(name) {
  if(!name) return;
  if(String(name).startsWith('db:')) { await pool.query('DELETE FROM file_uploads WHERE id=$1',[idOf(name)]); return; }
  await fs.unlink(localPath(name)).catch(()=>{});
}

export async function sendStored(res,name,{mime='application/octet-stream',filename,download=false,cache='private, no-store'}={}) {
  let data; try { data=await readStored(name); } catch(err) { if(err.code==='ENOENT'||err.status===404) return res.status(404).json({error:'Berkas tidak ditemukan.'}); throw err; }
  res.type(mime); res.set({'Cache-Control':cache,'X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes'});
  if(download) res.attachment(filename||'surat');
  else if(filename) res.set('Content-Disposition',`inline; filename="${path.basename(filename).replace(/["\\]/g,'_')}"`);
  const range=res.req.headers.range; const match=range&&/^bytes=(\d*)-(\d*)$/.exec(range);
  if(match && (match[1]||match[2])) { const total=data.length; let start=match[1]?Number(match[1]):Math.max(0,total-Number(match[2])); let end=match[1]&&match[2]?Number(match[2]):total-1; if(start>=total||start>end) return res.status(416).set('Content-Range',`bytes */${total}`).end(); end=Math.min(end,total-1); res.status(206).set({'Content-Range':`bytes ${start}-${end}/${total}`,'Content-Length':String(end-start+1)}); return res.end(data.subarray(start,end+1)); }
  res.set('Content-Length',String(data.length)); return res.end(data);
}
