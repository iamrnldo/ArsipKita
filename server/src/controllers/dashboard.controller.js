import {pool} from '../config/database.js';
export async function summary(req,res){
 const {rows:[counts]}=await pool.query(`SELECT COALESCE(SUM(direction='Keluar'),0) AS outgoing, COALESCE(SUM(direction='Masuk'),0) AS incoming,COUNT(*) AS total FROM letters WHERE category <> 'Rahasia'`);
 const {rows:recent}=await pool.query(`SELECT l.id,l.code,l.name,l.type,l.category,DATE_FORMAT(l.letter_date,'%d %b %Y') AS date,l.direction,u.name AS owner,l.original_filename FROM letters l JOIN users u ON u.id=l.uploaded_by WHERE l.category <> 'Rahasia' ORDER BY l.letter_date DESC,l.created_at DESC LIMIT 5`);
 res.json({counts,recent,updatedAt:new Date().toISOString()});
}
