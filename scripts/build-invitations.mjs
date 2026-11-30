import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {currentSchedule,escapeHtml as e,koreaDay,sameFilm,screeningPath,screeningSource,validRow,weekDays} from '../model.mjs';
import {dateLabel} from '../detail-format.mjs';
import {publicImageType,socialHead} from './build-sitemap.mjs';

async function readHistory(file){
  try{
    const entries=JSON.parse(await readFile(file,'utf8'));
    if(!Array.isArray(entries)||entries.some(item=>!Array.isArray(item)||item.length!==4||item.some(value=>typeof value!=='string')))throw Error('Invalid invitation history');
    return entries;
  }
  catch(error){if(error.code==='ENOENT')return [];throw error;}
}

export async function buildInvitations({base,theaters,revision,cover,images=new Map(),today=koreaDay(),out='dist',previousFile}){
  const days=weekDays(today),venues=new Map(theaters.map(t=>[t.id,t])),invitations=new Map();
  const historyFile=path.join(out,'theater-data','invitation-history.json');
  function add(id,day,time,title,live=null){
    if(!venues.has(id))return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!validRow({time,title}))throw Error('Invalid saved invitation for '+id);
    const link=screeningPath(id,day,time,title),previous=invitations.get(link);
    if(previous&&!sameFilm(previous.title,title))throw Error('Conflicting screening URL for '+id+' '+day+' '+time);
    invitations.set(link,{id,day,time,title,live});
  }
  for(const item of await readHistory(previousFile||historyFile))add(...item);
  for(const theater of theaters)for(const day of days){
    const schedule=currentSchedule(theater,day);
    for(const row of schedule.shows){
      if(row.posterUrl&&!images.has(row.posterUrl))images.set(row.posterUrl,publicImageType(row.posterUrl));
      add(theater.id,day,row.time,row.title,{poster:row.posterUrl,source:screeningSource(schedule,row)});
    }
  }
  const saved=[],sharePages=[];
  for(const [link,invitation] of invitations){
    const {id,day,time,title,live}=invitation,theater=venues.get(id);
    const label=day.slice(0,4)+'년 '+dateLabel(day)+' '+time;
    const heading=label+' '+title+' · '+theater.name;
    const status=live?(live.source||'공개 시간표 확인'):day<today?'지난 관람 일정':'현재 편성에서 이 회차를 확인할 수 없습니다';
    const description=[label,title,status,theater.price,theater.address].filter(Boolean).join(' · ');
    const type=live?.poster&&await images.get(live.poster);
    const preview=socialHead({title:heading,description,url:new URL(link,base).href,
      image:type?live.poster:cover,imageType:type||'image/jpeg',alt:type?title+' 포스터':'드라이브인 코리아 · 전국 자동차극장 지도'});
    const root='../../../../',params=new URLSearchParams({venue:id,date:day,film:title,time});
    const directory=path.join(out,link);
    await mkdir(directory,{recursive:true});
    await writeFile(path.join(directory,'index.html'),`<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(heading)}</title><meta name="robots" content="noindex,follow"><meta name="description" content="${e(description)}">
${preview}
<link rel="icon" href="${root}assets/cinema-icon.png"><link rel="stylesheet" href="${root}styles.css?v=${revision}"><script type="module" src="${root}theater-page.mjs?v=${revision}"></script></head>
<body><main class="standalone"><p>${e(theater.name)} · 공유한 회차</p><h1>${e(title)}</h1><p>${e(label)} · ${e(status)}</p><p>${e(theater.address)}</p><a class="back" data-fixed-screening href="${root}?${e(params)}#explore">지도에서 이 회차 보기</a></main></body></html>`);
    saved.push([id,day,time,title]);
    if(days.includes(day))sharePages.push(link);
  }
  await mkdir(path.dirname(historyFile),{recursive:true});
  await writeFile(historyFile,JSON.stringify(saved)+'\n');
  return sharePages;
}
