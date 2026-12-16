import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {saveBuffer,uploadRecord,readStored,deleteStored,MAX_FILE} from '../services/storage.service.js';

const cloud = Boolean(process.env.VERCEL || process.env.DB_STORAGE === 'true');
const dir=path.resolve(process.env.UPLOAD_DIR||'uploads');
if(!cloud) fs.mkdirSync(dir,{recursive:true});
const disk=cloud?null:multer.diskStorage({destination:dir,filename:(req,file,cb)=>cb(null,`${crypto.randomUUID()}${path.extname(file.originalname).slice(0,16)}`)});const storage=cloud?multer.memoryStorage():disk;
const newsTypes=new Set(['image/jpeg','image/png','image/webp']);
const error=(status,message)=>Object.assign(new Error(message),{status});

function wrapped(field,{limit=MAX_FILE,filter,temporary=false}={}) {
  const parser=multer({storage:temporary?multer.memoryStorage():storage,limits:{fileSize:limit,files:1},...(filter?{fileFilter:filter}:{})}).single(field);
  return (req,res,next)=>parser(req,res,async err=>{
    if(err) return next(err);
    try {
      if(req.body?.upload_id) {
        const row=await uploadRecord(req.body.upload_id,req.user?.sub,'ready');
        if(filter && !newsTypes.has(row.mime_type)) throw error(400,'Foto berita harus JPG, PNG, atau WebP.');
        if(Number(row.size)>limit) throw error(413,temporary?'Berkas untuk isi otomatis maksimal 15 MB.':'Ukuran berkas melebihi batas.');
        req.file={fieldname:field,originalname:row.filename,mimetype:row.mime_type,size:Number(row.size),filename:`db:${row.id}`,path:`db:${row.id}`};
        if(temporary){req.file.buffer=await readStored(req.file.filename);res.on('finish',()=>deleteStored(req.file.filename).catch(()=>{}));}
      } else if(req.file && cloud && !temporary) {
        const key=await saveBuffer(req.file,req.user?.sub); req.file.filename=key; req.file.path=key;
      }
      next();
    } catch(e){next(e);}
  });
}

export const upload={single:field=>wrapped(field)};
export const newsImageUpload={single:field=>wrapped(field,{limit:5*1024*1024,filter:(req,file,cb)=>{if(!newsTypes.has(file.mimetype))return cb(error(400,'Foto berita harus JPG, PNG, atau WebP.'));cb(null,true)}})};
export const extractUpload={single:field=>wrapped(field,{limit:Number(process.env.AI_MAX_FILE_BYTES||15728640),temporary:true})};
