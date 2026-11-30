import {mkdir,writeFile} from 'node:fs/promises';
import {currentSchedule,escapeHtml as e,koreaDay,labels} from '../model.mjs';
import {details} from '../detail-view.mjs';

export function socialHead({title,description,url,image,alt}) {
  const og={title,description,url,image,'image:alt':alt,type:'website',locale:'ko_KR',site_name:'드라이브인 코리아'};
  const twitter={card:'summary_large_image',title,description,image,'image:alt':alt};
  return ['<link rel="canonical" href="'+e(url)+'">',
    ...Object.entries(og).map(([key,value])=>'<meta property="og:'+key+'" content="'+e(value)+'">'),
    ...Object.entries(twitter).map(([key,value])=>'<meta name="twitter:'+key+'" content="'+e(value)+'">')
  ].join('\n');
}

async function isPublicImage(url) {
  if(!/^https?:\/\//i.test(url))return false;
  try {
    const response=await fetch(url,{signal:AbortSignal.timeout(5000)});
    try {
      if(!response.ok || !response.headers.get('content-type')?.startsWith('image/') || !response.body)return false;
      const reader=response.body.getReader();
      try {return (await reader.read()).value?.length>0;} finally {reader.releaseLock();}
    } finally {await response.body?.cancel();}
  } catch {return false;}
}

export async function buildTheaterPages({base,theaters,revision,cover}) {
  const today=koreaDay(),urls=[base.href],images=new Map();
  const candidates=t=>currentSchedule(t,today).shows.slice().sort((a,b)=>a.time.localeCompare(b.time));
  for(const t of theaters)for(const row of candidates(t)){
    if(row.posterUrl&&!images.has(row.posterUrl))images.set(row.posterUrl,isPublicImage(row.posterUrl));
  }
  for(const t of theaters){
    const path='theaters/'+t.id+'/',url=new URL(path,base).href;
    urls.push(url);
    const shows=candidates(t);
    let image=cover,alt='드라이브인 코리아 · 전국 자동차극장 지도';
    for(const row of shows){
      if(row.posterUrl && await images.get(row.posterUrl)){image=row.posterUrl;alt=row.title+' 포스터';break;}
    }
    const title=t.name+' · 오늘의 상영시간표 및 입장조건 | 드라이브인 코리아';
    const price=t.price && (/차량|차량당|차당|무료/.test(t.price)?t.price:'차량 1대 '+t.price);
    const description=[
      shows.length && '[오늘 상영] '+today.slice(5).replace('-','/')+' '+shows.map(r=>r.time+' '+r.title).join(', '),
      price||'차량 요금 문의',labels.suv[t.suv],!shows.length&&'저녁 날씨 및 상영시간표 안내','위치: '+t.address
    ].filter(Boolean).join(' · ');
    const preview=socialHead({title,description,url,image,alt});
    const fallback={...t,schedule:{date:today,status:'unavailable',shows:[]},weather:null};
    const markup=details(fallback,today,{staticPage:true,dated:false}).replace(/<h2>(.*?)<\/h2>/,'<h1>$1</h1>');
    await mkdir('dist/'+path,{recursive:true});
    await writeFile('dist/'+path+'index.html',`<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(title)}</title><meta name="description" content="${e(description)}">
${preview}
<link rel="icon" href="../../assets/cinema-icon.png"><link rel="stylesheet" href="../../styles.css?v=${revision}">
<script type="module" src="../../theater-page.mjs?v=${revision}"></script></head>
<body><header class="top"><div class="wrap nav"><a class="brand" href="../../"><img src="../../assets/cinema-icon.png" alt="" width="32" height="32">전국 자동차극장 지도</a></div></header>
<main class="standalone"><a class="back" href="../../?venue=${e(t.id)}#explore">지도에서 극장 보기</a>
<article data-id="${e(t.id)}">${markup}</article></main></body></html>`);
  }
  await writeFile('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(url=>'<url><loc>'+e(url)+'</loc></url>').join('')+'</urlset>');
}
