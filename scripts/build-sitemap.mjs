import {mkdir,writeFile} from 'node:fs/promises';
import {currentSchedule,escapeHtml as e,koreaDay,labels,screeningSource} from '../model.mjs';
import {details} from '../detail-view.mjs';

export function socialHead({title,description,url,image,imageType='image/jpeg',alt}) {
  const og={title,description,url,image,'image:type':imageType,'image:alt':alt,type:'website',locale:'ko_KR',site_name:'드라이브인 코리아'};
  const twitter={card:'summary_large_image',title,description,image,'image:alt':alt};
  return ['<link rel="canonical" href="'+e(url)+'">',
    ...Object.entries(og).map(([key,value])=>'<meta property="og:'+key+'" content="'+e(value)+'">'),
    ...Object.entries(twitter).map(([key,value])=>'<meta name="twitter:'+key+'" content="'+e(value)+'">')
  ].join('\n');
}

export async function publicImageType(url) {
  if(!/^https?:\/\//i.test(url))return null;
  try {
    const response=await fetch(url,{signal:AbortSignal.timeout(5000)});
    if(!response.body)return null;
    const reader=response.body.getReader();
    try {
      if(!response.ok)return null;
      // Some ticket sites serve real JPEGs with a nonstandard "jpg" Content-Type.
      const prefix=Buffer.alloc(16);
      let bytes=0;
      while(bytes<prefix.length){
        const {value,done}=await reader.read();
        if(done)break;
        bytes+=Buffer.from(value.buffer,value.byteOffset,value.byteLength).copy(prefix,bytes);
      }
      if(bytes>=3 && prefix.readUIntBE(0,3)===0xffd8ff)return 'image/jpeg';
      if(prefix.subarray(0,8).toString('hex')==='89504e470d0a1a0a')return 'image/png';
      if(/^GIF8[79]a/.test(prefix.toString('ascii',0,6)))return 'image/gif';
      if(prefix.toString('ascii',0,4)==='RIFF' && prefix.toString('ascii',8,12)==='WEBP')return 'image/webp';
      if(prefix.toString('ascii',4,12)==='ftypavif')return 'image/avif';
      return null;
    } finally {await reader.cancel();}
  } catch {return null;}
}

export async function buildTheaterPages({base,theaters,revision,cover,images=new Map(),today=koreaDay()}) {
  const urls=[base.href];
  const candidates=t=>currentSchedule(t,today).shows.slice().sort((a,b)=>a.time.localeCompare(b.time));
  for(const t of theaters)for(const row of candidates(t)){
    if(row.posterUrl&&!images.has(row.posterUrl))images.set(row.posterUrl,publicImageType(row.posterUrl));
  }
  for(const t of theaters){
    const path='theaters/'+t.id+'/',url=new URL(path,base).href;
    urls.push(url);
    const shows=candidates(t);
    let image=cover,imageType='image/jpeg',alt='드라이브인 코리아 · 전국 자동차극장 지도';
    for(const row of shows){
      const type=await images.get(row.posterUrl);
      if(type){image=row.posterUrl;imageType=type;alt=row.title+' 포스터';break;}
    }
    const title=t.name+' · 오늘의 상영시간표 및 입장조건 | 드라이브인 코리아';
    const todaySchedule=currentSchedule(t,today);
    const programText=shows.map(row=>{
      const origin=screeningSource(todaySchedule,row);
      return row.time+' '+row.title+(origin?' ('+origin+')':'');
    }).join(', ');
    const price=t.price && (/차량|차량당|차당|무료/.test(t.price)?t.price:'차량 1대 '+t.price);
    const description=[
      shows.length && today.slice(5).replace('-','/')+' 편성 기준 · 다른 날짜는 링크에서 확인 · [오늘 상영] '+programText,
      price||'차량 요금 문의',labels.suv[t.suv],!shows.length&&'저녁 날씨 및 상영시간표 안내','위치: '+t.address
    ].filter(Boolean).join(' · ');
    const daily={title,description,url,image,imageType,alt};
    const fallback={...t,schedule:{date:today,status:'unavailable',shows:[]},weather:null};
    const markup=details(fallback,today,{staticPage:true,dated:false}).replace(/<h2>(.*?)<\/h2>/,'<h1>$1</h1>');
    // This permanent second URL can be shared for any selected day, even after the week rolls over.
    const weekly={
      title:t.name+' · 주간 상영시간표 및 입장조건 | 드라이브인 코리아',
      description:['선택한 날짜의 상영시간표와 입장 조건',price||'차량 요금 문의',labels.suv[t.suv],'위치: '+t.address].join(' · '),
      url:new URL('week/',url).href,image:cover,alt:'드라이브인 코리아 · 전국 자동차극장 지도'
    };
    for(const [suffix,root,meta] of [['','../../',daily],['week/','../../../',weekly]]){
      const directory='dist/'+path+suffix;
      await mkdir(directory,{recursive:true});
      await writeFile(directory+'index.html',`<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(meta.title)}</title><meta name="description" content="${e(meta.description)}">
${socialHead(meta)}
<link rel="icon" href="${root}assets/cinema-icon.png"><link rel="stylesheet" href="${root}styles.css?v=${revision}">
<script type="module" src="${root}theater-page.mjs?v=${revision}"></script></head>
<body><header class="top"><div class="wrap nav"><a class="brand" href="${root}"><img src="${root}assets/cinema-icon.png" alt="" width="32" height="32">전국 자동차극장 지도</a></div></header>
<main class="standalone"><a class="back" href="${root}?venue=${e(t.id)}#explore">지도에서 극장 보기</a>
<article data-id="${e(t.id)}">${markup}</article></main></body></html>`);
    }
  }
  await writeFile('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(url=>'<url><loc>'+e(url)+'</loc></url>').join('')+'</urlset>');
}
