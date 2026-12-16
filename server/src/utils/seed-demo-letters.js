// Mengisi tabel `letters` dengan surat CONTOH (kode diawali "DEMO/") agar dashboard Analitik punya data untuk demo.
//   npm run seed-demo            -> tambah data contoh (30 bulan terakhir)
//   npm run seed-demo -- --remove -> hapus semua data contoh (kode "DEMO/%")
import 'dotenv/config';
import crypto from 'node:crypto';
import {generateDemoLetters} from './demo-data.js';

const {pool}=await import('../config/database.js');
const remove=process.argv.includes('--remove');
try{
  const {rows:[existing]}=await pool.query("SELECT COUNT(*) AS n FROM letters WHERE code LIKE $1",['DEMO/%']);
  if(remove){
    await pool.query("DELETE FROM letters WHERE code LIKE $1",['DEMO/%']);
    console.log(`Dihapus ${existing.n} surat contoh.`);
  }else{
    if(Number(existing.n)>0){console.log(`Sudah ada ${existing.n} surat contoh. Jalankan "npm run seed-demo -- --remove" dulu bila ingin membuat ulang.`);}
    else{
      const {rows:[admin]}=await pool.query("SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1");
      if(!admin)throw new Error('Belum ada akun Admin. Jalankan server sekali atau npm run create-admin terlebih dahulu.');
      const data=generateDemoLetters();
      for(const l of data){
        await pool.query('INSERT INTO letters(id,code,name,type,category,letter_date,direction,uploaded_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[crypto.randomUUID(),l.code,l.name,l.type,l.category,l.letter_date,l.direction,admin.id]);
      }
      console.log(`Berhasil menambahkan ${data.length} surat contoh (kode DEMO/...).`);
    }
  }
}catch(err){console.error('Gagal:',err.message);process.exitCode=1}finally{await pool.end()}
