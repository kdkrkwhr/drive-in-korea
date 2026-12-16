import {readFile,writeFile,mkdir,cp,rm,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validate} from './validate.mjs';
import {socialHead,buildTheaterPages} from './build-sitemap.mjs';
import {buildInvitations} from './build-invitations.mjs';
import {escapeHtml as e,koreaDay,reviewSchedule} from '../model.mjs';
const data=validate(JSON.parse(await readFile('theater-data/latest.json','utf8')));
const catalog=JSON.parse(await readFile('theater-data/theaters-master.json','utf8'));
const driveThru=JSON.parse(await readFile('theater-data/drive-thru.json','utf8'));
for(const t of data.theaters){
  if(t.schedule)t.schedule=reviewSchedule(t.id,t.schedule);
  if(t.upcomingSchedules)t.upcomingSchedules=t.upcomingSchedules.map(s=>reviewSchedule(t.id,s));
  const nearby=driveThru.venues[t.id];
  const point=Number.isFinite(t.arrival?.lat)&&Number.isFinite(t.arrival?.lon)?t.arrival:t;
  if(nearby&&nearby.lat===point.lat&&nearby.lon===point.lon){
    t.driveThru={checkedOn:driveThru.checkedOn,stops:nearby.stops};
  }
}
const currentIds=new Set(catalog.map(t=>t.id));
if(catalog.some(t=>t.operationStatus==='closed')||data.theaters.some(t=>!currentIds.has(t.id)||t.operationStatus==='closed')){
  throw Error('Remove retired venues from the public catalog and refresh the snapshot before publishing');
}
const base=new URL(process.env.SITE_URL || 'https://kdkrkwhr.github.io/drive-in-korea/');
if(base.protocol!=='https:')throw Error('SITE_URL must use HTTPS');
base.pathname=base.pathname.replace(/\/?$/,'/');base.search='';base.hash='';
await mkdir('dist/theater-data',{recursive:true});
await mkdir('dist/theaters',{recursive:true});
const ids=new Set(data.theaters.map(t=>t.id));
for(const entry of await readdir('dist/theaters',{withFileTypes:true})){
  if(entry.isDirectory() && !ids.has(entry.name))await rm('dist/theaters/'+entry.name,{recursive:true,force:true,maxRetries:3});
}
await cp('assets','dist/assets',{recursive:true});
await cp('theater-data/theaters-master.json','dist/theater-data/theaters-master.json');
const key=process.env.NAVER_MAPS_KEY||'';
if(!/^[a-zA-Z0-9_-]{0,100}$/.test(key))throw Error('Invalid NAVER_MAPS_KEY');
const modules = ['app.mjs','project-search.mjs','table-view.mjs','detail-view.mjs','detail-format.mjs','drive-thru.mjs','drive-thru-pins.mjs','map-engine.mjs','model.mjs','minute-clock.mjs','theater-page.mjs'];
const assets = new Map();
for (const file of [...modules,'styles.css']) assets.set(file, await readFile(file,'utf8'));
assets.set('runtime-config.mjs', 'export const naverKey = '+JSON.stringify(key)+';\n');
const hash = createHash('sha256');
for (const [name, body] of assets) hash.update(name).update(body);
const revision = hash.digest('hex').slice(0,12);
for (const [file, body] of assets) {
  const built = file.endsWith('.mjs')
    ? body.replace(/(from\s*['"]\.\/[^'"]+\.mjs)(['"])/g, '$1?v='+revision+'$2')
    : body;
  await writeFile('dist/'+file,built);
}
let index=await readFile('index.html','utf8');
const list=data.theaters.map(t=>`<li><a href="./theaters/${t.id}/">${e(t.name)}</a>${t.programMode==='event'?' · 행사 연계 상영':t.operation==='unknown'?' · 영업 미확인':''}</li>`).join('');
const cover=new URL('assets/share-cover.jpg',base).href;
const preview=socialHead({title:index.match(/<title>(.*?)<\/title>/)[1],description:index.match(/<meta name="description" content="([^"]+)"/)[1],url:base.href,image:cover,alt:'드라이브인 코리아 · 전국 자동차극장 지도'});
index=index.replace('<!-- social-preview -->',preview).replace('<!-- directory -->',`<details class="static-index"><summary>전체 극장 페이지 · ${data.theaters.length}곳</summary><ul>${list}</ul></details>`);
index = index.replace('<!-- nojs-directory -->', '<ul>'+list+'</ul>');
index = index.replace('href="./styles.css"','href="./styles.css?v='+revision+'"')
  .replace('src="./app.mjs"','src="./app.mjs?v='+revision+'"');
await writeFile('dist/index.html',index);
const missingPage=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>페이지를 찾을 수 없습니다 | 드라이브인 코리아</title>
<link rel="stylesheet" href="${e(new URL('styles.css?v='+revision,base).href)}"></head>
<body><main class="not-found"><img src="${e(new URL('assets/cinema-icon.png',base).href)}" width="44" height="44" alt="">
<h1>페이지를 찾을 수 없습니다</h1><p>예전에 저장한 극장 링크라면 현재 목록에서 제외됐을 수 있습니다.</p>
<a class="back" href="${e(base.href)}">자동차극장 지도 보기</a></main></body></html>`;
await writeFile('dist/404.html',missingPage);
const pageOptions={base,theaters:data.theaters,revision,cover,images:new Map(),today:koreaDay()};
await buildTheaterPages(pageOptions);
const sharePages=await buildInvitations({...pageOptions,previousFile:process.env.INVITATION_HISTORY});
await writeFile('dist/theater-data/latest.json',JSON.stringify({...data,sharePages},null,2)+'\n');
await writeFile('dist/robots.txt','User-agent: *\nAllow: /\nSitemap: '+new URL('sitemap.xml',base).href+'\n');
await writeFile('dist/.nojekyll','');console.log('Built '+data.theaters.length+' venue pages for '+base.href);
