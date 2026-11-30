if(!process.argv.includes('--built'))await import('./build.mjs');
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.json':'application/json','.xml':'application/xml','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const root=path.resolve('dist');
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');let rel=decodeURIComponent(url.pathname);if(rel.endsWith('/'))rel+='index.html';const file=path.resolve(root,'.'+rel);if(!file.startsWith(root+path.sep))throw Error();const body=await readFile(file);res.writeHead(200,{'content-type':types[path.extname(file)]||'text/plain'});res.end(body);}catch{
  const missing=await readFile(path.join(root,'404.html')).catch(()=>null);
  res.writeHead(404,{'content-type':missing?'text/html; charset=utf-8':'text/plain'});
  res.end(missing||'Not found');
}});
server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
