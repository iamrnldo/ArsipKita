import app from './app.js';
if(!process.env.JWT_SECRET&&process.env.BETTER_AUTH_SECRET)process.env.JWT_SECRET=process.env.BETTER_AUTH_SECRET;
export default function handler(req,res){
  const raw=req.url||'';
  const parsed=new URL(raw,'http://localhost');
  const route=parsed.searchParams.get('__arsipkita_path');
  if(route&&parsed.pathname==='/api'){parsed.searchParams.delete('__arsipkita_path');req.url='/api/'+route+(parsed.search||'');}
  const pathname=(req.url||'').split('?')[0];
  if((pathname==='/'||pathname==='/api'||pathname==='/healthz')&&req.method==='GET')req.url='/api/health';
  return app(req,res);
}
export {app};
