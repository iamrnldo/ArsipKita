import {pool} from '../config/database.js';
import {AiError,extractLetterMetadata} from '../services/gemini.service.js';
import {deleteStored} from '../services/storage.service.js';

/** POST /api/v1/surat/extract — usulan metadata surat dari AI. Tidak menyimpan apa pun ke tabel surat. */
export async function extractLetter(req,res){
  if(!req.file)return res.status(400).json({error:'Pilih berkas surat terlebih dahulu.'});
  // Surat Rahasia tidak boleh dikirim ke layanan AI eksternal.
  if(req.body?.category==='Rahasia'){if(req.file.filename?.startsWith('db:'))await deleteStored(req.file.filename);return res.status(403).json({error:'Isi otomatis dinonaktifkan untuk surat Rahasia.'});}
  try{
    const extracted=await extractLetterMetadata(req.file);
    // Catat pemakaian saja (tanpa isi surat) untuk audit.
    await pool.query('INSERT INTO audit_logs(actor_id,action,entity_type,ip_address) VALUES($1,$2,$3,$4)',[req.user.sub,'ai_extract','letter',req.ip]).catch(()=>{});
    res.json({extracted});
  }catch(err){
    if(err instanceof AiError)return res.status(err.status).json({error:err.message});
    throw err;
  }finally{if(req.file.filename?.startsWith('db:'))await deleteStored(req.file.filename).catch(()=>{});}
}
