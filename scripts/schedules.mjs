import {validRow} from '../model.mjs';
export function plainText(html){
  return html.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ').replace(/<(?:br\b[^>]*|\/(?:p|div|li|tr|h[1-6]))\s*\/?>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&(?:quot|#34);/gi,'"').replace(/&#(?:39|x27);|&apos;/gi,"'").replace(/&amp;/g,'&').replace(/[ \t\r]+/g,' ').replace(/\n\s*\n/g,'\n').trim();
}
// An evidence span must bind one full calendar date, one showtime and the exact movie.
export function acceptsEvidence(row,day,sourceText){
  if(!validRow(row)||typeof row.evidence!=='string'||row.evidence.length>240||!sourceText.includes(row.evidence)||!row.evidence.includes(row.title))return false;
  const dates=row.evidence.match(/\d{4}[-./]\d{1,2}[-./]\d{1,2}/g)||[];
  const times=row.evidence.match(/(?<!\d)(?:[01]\d|2[0-3]):[0-5]\d(?!\d)/g)||[];
  if(dates.length!==1||times.length!==1||times[0]!==row.time)return false;
  const [y,m,d]=dates[0].split(/[-./]/);return [y,m.padStart(2,'0'),d.padStart(2,'0')].join('-')===day;
}
const weekdays='일월화수목금토';
function announcedDay(year,month,date){const d=new Date(Date.UTC(year,month-1,date));return d.getUTCDate()===date&&d.getUTCMonth()===month-1?d:null;}
export function gwangjuShows(text,day,noticeYear){
  // The operator dates each notice and prints the matching Korean weekdays.
  const headers=[...text.matchAll(/(\d{1,2})월\s*(\d{1,2})일\s*(?:[~～-]\s*(?:(\d{1,2})월\s*)?(\d{1,2})일)?\s*\(([일월화수목금토]+)\)\s*시간표/g)];
  for(let i=0;i<headers.length;i++){
    const h=headers[i];
    const explicitYear=/(20\d{2})년\s*$/.exec(text.slice(Math.max(0,h.index-10),h.index));
    for(const y of [explicitYear?Number(explicitYear[1]):noticeYear].filter(Number.isInteger)){
      const m1=+h[1],m2=+(h[3]||m1),a=announcedDay(y,m1,+h[2]),b=announcedDay(y+Number(m2<m1),m2,+(h[4]||h[2]));
      if(!a||!b)continue;const days=Math.round((b-a)/86400000)+1;if(days<1||days>7)continue;
      const dates=Array.from({length:days},(_,n)=>new Date(+a+n*86400000));
      if(dates.map(d=>weekdays[d.getUTCDay()]).join('')!==h[5]||!dates.some(d=>d.toISOString().startsWith(day)))continue;
      const block=text.slice(h.index+h[0].length,headers[i+1]?.index??text.length).split(/#|오시는\s*당일|상호\s*:/)[0].slice(0,1100);
      const shows=[...block.matchAll(/\d+회\s*['‘“"]([^'’”"\n]{1,100})['’”"]\s*(?:\([^)]*\))?\s*[☞→:]?\s*(am|pm)\s*(\d{1,2})\s*(?::\s*(\d{2})|시(?:\s*(\d{1,2})분)?)/gi)]
        .filter(r=>+r[3]>=1&&+r[3]<=12).map(r=>({title:r[1].trim(),time:String(+r[3]%12+(r[2].toLowerCase()==='pm'?12:0)).padStart(2,'0')+':'+(r[4]||r[5]||'00').padStart(2,'0')}));
      if(shows.length && shows.every(validRow) && shows.length===(block.match(/\d+회/g)||[]).length)return shows;
    }
  }return [];
}
// This operator explicitly titles its live daily program "오늘 밤 운행표".
export function yongbongsanShows(text, day, receivedAt) {
  if (!receivedAt || !Number.isFinite(Date.parse(receivedAt))) return [];
  const responseDay=new Date(Date.parse(receivedAt)+9*3600000).toISOString().slice(0,10);
  if(responseDay!==day)return [];
  const [year,month,date]=day.split('-').map(Number);
  if(!text.includes('© '+year+' 용봉산자동차극장'))return [];
  const header=/오늘 밤 운행표\s*(\d{1,2})월\s*(\d{1,2})일\s*\(([일월화수목금토])\)/.exec(text);
  if(!header||+header[1]!==month||+header[2]!==date||header[3]!==weekdays[new Date(day).getUTCDay()])return [];
  const block=text.slice(header.index+header[0].length).split(/오늘 홍성 일몰|입장 후 차량 라디오/)[0];
  const program=block.replace(/^\s*오늘 첫 상영\s*\d\d:\d\d\s*/,'').replace(/\s+/g,' ').trim();
  if(program.length>600)return [];
  const rows=[];let rest=program;
  while(rest){const m=/^(.{1,100}?)\s+([01]\d|2[0-3]):([0-5]\d)(?:\s+|$)/.exec(rest);if(!m)return [];
    rows.push({title:m[1].trim(),time:m[2]+':'+m[3]});rest=rest.slice(m[0].length);}
  return rows;
}
// This operator prints a date range without a year. A reviewed notice anchors the year.
export function jangheungShows(html,day,note) {
  if (!note || day<note.from || day>note.through) return [];
  const label=d=>d.slice(5).replace('-','.')+'('+weekdays[new Date(d+'T12:00:00Z').getUTCDay()]+')';
  const range=label(note.from)+'-'+label(note.through);
  const rows=[];
  for (const table of html.replace(/<!--[\s\S]*?-->/g,'').matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const title=plainText(/<caption>([\s\S]*?)<\/caption>/i.exec(table[1])?.[1]||'');
    for (const tr of table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells=[...tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>plainText(m[1]));
      if(cells[0]?.replace(/\s/g,'')!==range)continue;
      for(const cell of cells.slice(1)){
        const time=/^(am|pm)\s*(1[0-2]|[1-9]):([0-5]\d)$/i.exec(cell);
        if(!time)continue;
        const row={title,time:String(+time[2]%12+(time[1].toLowerCase()==='pm'?12:0)).padStart(2,'0')+':'+time[3]};
        if(validRow(row))rows.push(row);
      }
    }
  }
  return rows;
}
export function movieRating(value) {
  const label = String(value ?? '').replace(/\s/g,'');
  if (/^(전체|전체관람가|ALL)$/i.test(label)) return '전체관람가';
  if (/^(청불|청소년관람불가|19세(?:이상)?(?:관람가)?)$/.test(label)) return '청소년관람불가';
  const age = /^(12|15)세(?:이상)?(?:관람가)?$/.exec(label);
  return age ? age[1]+'세이상관람가' : null;
}
function posterUrl(value) {
  if (typeof value !== 'string' || value.length>2000) return null;
  try { const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null; }
  catch { return null; }
}
function movieFields(movie) {
  const duration=/^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(movie.duration);
  const minutes=duration ? Number(duration[1]||0)*60+Number(duration[2]||0) : 0;
  const picture=Array.isArray(movie.image)?movie.image[0]:movie.image;
  return {rating:movieRating(movie.contentRating),runtime:minutes>0&&minutes<=1440?minutes:null,posterUrl:posterUrl(picture?.contentUrl||picture?.url||picture),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(movie.datePublished) ? {releaseDate:movie.datePublished} : {})};
}
function structuredItems(html) {
  const items=[];
  function add(value) {
    if (Array.isArray(value)) { value.forEach(add); return; }
    if (!value || typeof value!=='object') return;
    items.push(value);
    if (value['@graph']) add(value['@graph']);
  }
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { add(JSON.parse(m[1])); } catch { /* Ignore malformed markup from the operator. */ }
  }
  return items;
}
export function movieDetail(html,title,url) {
  const movies=structuredItems(html).filter(item=>item['@type']==='Movie' && item.name===title && item.url===url);
  if(movies.length!==1)return {};
  const fields=movieFields(movies[0]);
  return Object.values(fields).some(Boolean)?{...fields,metadataSource:url}:{};
}
// Each enrichment page must be the cinema's own film link, bound to the visible title.
export async function yongbongsanMetadata(rows,html,fetchPage) {
  const links=new Map();
  for (const m of html.matchAll(/<a\b[^>]*\bhref=["'](\/now-showing\/\d+)["'][^>]*>([^<>]+)<\/a>/gi)) {
    const title=plainText(m[2]), url='https://cinecar.com'+m[1];
    links.set(title,links.has(title)&&links.get(title)!==url?null:url);
  }
  const details=new Map();
  await Promise.all([...new Set(rows.map(r=>r.title))].map(async title=>{
    const url=links.get(title); if (!url) return;
    try { details.set(title,movieDetail(await fetchPage(url),title,url)); } catch { /* Keep the confirmed screening. */ }
  }));
  return rows.map(r=>({...r,...details.get(r.title)}));
}
export function evidencedFields(row) {
  const evidence=row.evidence.replace(/\s/g,'');
  const grade=evidence.match(/전체관람가|(?:12|15)세(?:이상)?(?:관람가)?|청소년관람불가|청불/);
  const minutes=evidence.match(/(?<!\d)(\d{1,4})분/);
  return {title:row.title,time:row.time,rating:grade&&movieRating(grade[0])===movieRating(row.rating)?movieRating(row.rating):null,
    runtime:minutes && +minutes[1]===row.runtime && row.runtime>0 && row.runtime<=1440?row.runtime:null,
    posterUrl:row.posterUrl && row.evidence.includes(row.posterUrl)?posterUrl(row.posterUrl):null};
}
export function extractEvents(html,day){
  const rows=[], items=structuredItems(html);
  const byId=new Map();
  for(const item of items){
    if(item['@type']==='Movie' && item['@id'])byId.set(item['@id'],byId.has(item['@id'])?null:item);
  }
  function visit(v){
    if(v['@type']!=='ScreeningEvent'||typeof v.startDate!=='string'||!/(?:Z|[+-]\d\d:\d\d)$/.test(v.startDate))return;
    const work=v.workPresented, movie=work?.name?work:byId.get(work?.['@id']);
    if(!movie?.name)return;
    if(v.eventStatus && !['https://schema.org/EventScheduled','http://schema.org/EventScheduled','EventScheduled'].includes(v.eventStatus))return;
    const ts=Date.parse(v.startDate);if(!Number.isFinite(ts))return;
    const kst=new Date(ts+9*3600000).toISOString();const row={title:movie.name,time:kst.slice(11,16)};if(kst.startsWith(day)&&validRow(row)) {
      const fields=movieFields(movie);
      rows.push(Object.values(fields).some(Boolean)?{...row,...fields}:row);
    }
  }
  items.forEach(visit);
  return rows;
}
export function uniqueRows(rows,previous=[]) {
  const result=new Map();
  for (const row of rows) {
    const key=row.time+'|'+row.title;
    const earlier=result.get(key)||previous.find(r=>r.time===row.time&&r.title===row.title);
    result.set(key,{title:row.title,time:row.time,rating:row.rating??earlier?.rating??null,
      runtime:row.runtime??earlier?.runtime??null,posterUrl:row.posterUrl??earlier?.posterUrl??null,
      ...(row.metadataSource||earlier?.metadataSource?{metadataSource:row.metadataSource||earlier.metadataSource}:{})});
  }
  return [...result.values()].sort((a,b)=>a.time.localeCompare(b.time));
}
