import express from 'express';
import app from './app.js';
import {initializeDatabase} from './config/database.js';
const wrapper=express();
wrapper.use(app);
if(!process.env.VERCEL){
  const port=Number(process.env.PORT||5000);
  initializeDatabase().catch(err=>console.error('MySQL setup:',err.message));
  wrapper.listen(port,'0.0.0.0',()=>console.log(`ArsipKita API listening on ${port}`));
}
export default wrapper;
