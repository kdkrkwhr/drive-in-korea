import {readFile,writeFile,mkdir,cp,rm,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validate} from './validate.mjs';
import {details} from '../detail-view.mjs';
import {escapeHtml as e} from '../model.mjs';
const data=validate(JSON.parse(await readFile('theater-data/latest.json','utf8')));
const catalog=JSON.parse(await readFile('theater-data/theaters-master.json','utf8'));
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
await cp('theater-data/latest.json','dist/theater-data/latest.json');
const key=process.env.NAVER_MAPS_KEY||'';
if(!/^[a-zA-Z0-9_-]{0,100}$/.test(key))throw Error('Invalid NAVER_MAPS_KEY');
const modules = ['app.mjs','table-view.mjs','detail-view.mjs','detail-format.mjs','map-engine.mjs','model.mjs','minute-clock.mjs','theater-page.mjs'];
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
index=index.replace('<!-- canonical -->',`<link rel="canonical" href="${e(base.href)}">`).replace('<!-- directory -->',`<details class="static-index"><summary>전체 극장 페이지 · ${data.theaters.length}곳</summary><ul>${list}</ul></details>`);
index = index.replace('<!-- nojs-directory -->', '<ul>'+list+'</ul>');
index = index.replace('href="./styles.css"','href="./styles.css?v='+revision+'"')
  .replace('src="./app.mjs"','src="./app.mjs?v='+revision+'"');
await writeFile('dist/index.html',index);
const urls=[base.href];
for(const t of data.theaters){
  const path='theaters/'+t.id+'/';const canonical=new URL(path,base).href;urls.push(canonical);
  // The permanent HTML keeps contacts and entry conditions usable without a clock.
  const fallback={...t,schedule:{date:t.schedule.date,status:'unavailable',shows:[]},weather:null};
  const markup=details(fallback,t.schedule.date,{staticPage:true,dated:false}).replace(/<h2>(.*?)<\/h2>/,'<h1>$1</h1>');
  await mkdir('dist/'+path,{recursive:true});
  await writeFile('dist/'+path+'index.html',`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(t.name)} · 입장 조건과 상영시간표 | 드라이브인 코리아</title><meta name="description" content="${e(t.city+' '+t.name+' 주소, 차량 조건, 공식 상영 안내 및 저녁 기상 정보')}"><link rel="canonical" href="${e(canonical)}"><link rel="icon" href="../../assets/cinema-icon.png"><link rel="stylesheet" href="../../styles.css?v=${revision}"></head><body><header class="top"><div class="wrap nav"><a class="brand" href="../../"><img src="../../assets/cinema-icon.png" alt="" width="32" height="32"> 전국 자동차극장 지도</a></div></header><main class="standalone"><a class="back" href="../../#explore">← 전국 지도</a><label class="day-picker standalone-day" hidden><span>관람일</span><select id="venue-day" aria-label="관람일 선택"></select></label><noscript><p>상영시간표와 저녁 날씨는 극장 및 기상청 링크에서 확인해 주세요.</p></noscript><article data-id="${t.id}">${markup}</article></main><script type="application/json" id="venue-data">${JSON.stringify(t).replace(/</g,'\\u003c')}</script><script type="module" src="../../theater-page.mjs?v=${revision}"></script></body></html>`);
}
await writeFile('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(x=>'<url><loc>'+e(x)+'</loc></url>').join('')+'</urlset>');
await writeFile('dist/robots.txt','User-agent: *\nAllow: /\nSitemap: '+new URL('sitemap.xml',base).href+'\n');
await writeFile('dist/.nojekyll','');console.log('Built '+data.theaters.length+' venue pages for '+base.href);
