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
export function extractEvents(html,day){
  const rows=[];
  function visit(v){if(!v||typeof v!=='object')return;if(Array.isArray(v)){v.forEach(visit);return;}
    if(v['@graph'])visit(v['@graph']);
    if(v['@type']!=='ScreeningEvent'||!v.workPresented?.name||typeof v.startDate!=='string'||!/(?:Z|[+-]\d\d:\d\d)$/.test(v.startDate))return;
    if(v.eventStatus && !['https://schema.org/EventScheduled','http://schema.org/EventScheduled','EventScheduled'].includes(v.eventStatus))return;
    const ts=Date.parse(v.startDate);if(!Number.isFinite(ts))return;
    const kst=new Date(ts+9*3600000).toISOString();const row={title:v.workPresented.name,time:kst.slice(11,16)};if(kst.startsWith(day)&&validRow(row))rows.push(row);
  }
  for(const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi))try{visit(JSON.parse(m[1]));}catch{}
  return rows;
}
export function uniqueRows(rows){return [...new Map(rows.map(r=>[r.time+'|'+r.title,{title:r.title,time:r.time}])).values()].sort((a,b)=>a.time.localeCompare(b.time));}

