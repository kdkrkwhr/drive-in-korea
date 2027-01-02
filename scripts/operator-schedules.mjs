import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {validRow} from '../model.mjs';
import {plainText, movieRating} from './schedules.mjs';

const weekdays='일월화수목금토';
const weekday=day=>weekdays[new Date(day+'T12:00:00Z').getUTCDay()];
const bookingCodes={osong:'00033',blumacine:'00034'};
const clean=html=>html.replace(/<!--[\s\S]*?-->/g,'');
const lines=html=>plainText(clean(html)).split('\n').map(line=>line.trim()).filter(Boolean);
function clock(period,hour,minute){
  if(+hour<1||+hour>12||+minute>59)return null;
  return String(+hour%12+(period.toLowerCase()==='pm'?12:0)).padStart(2,'0')+':'+String(minute).padStart(2,'0');
}

export function feedUrl(t,day){
  if(bookingCodes[t.id])return 'https://frontapi.bigbrothers.co.kr/api/cinema/booking/showtime-dates?'+new URLSearchParams({cinemaCode:bookingCodes[t.id],searchDate:day.replaceAll('-','')});
  if(t.id==='pyeongtaek')return new URL('/assets/data/now-showing-data.json',t.scheduleUrl).href;
  return t.scheduleUrl;
}
function bookingShows(json,code,day){
  if(json.code!=='200'||!Array.isArray(json.body))throw Error('Booking feed unavailable');
  const date=day.replaceAll('-',''),rows=[];
  for(const film of json.body){
    if(film.bizCode!==code||film.playDate!==date)continue;
    for(const screen of film.scheduleList||[])for(const show of screen.viewTypeList||[]){
      if(show.bizCode!==code||show.playDate!==date||show.movieCode!==film.movieCode||!/^\d{4}$/.test(show.startTime))continue;
      const row={title:film.movieName,time:show.startTime.slice(0,2)+':'+show.startTime.slice(2),
        rating:movieRating(film.ratrgGradeName),runtime:Number.isInteger(show.runningTime)&&show.runningTime>0&&show.runningTime<=1440?show.runningTime:null,
        posterUrl:typeof film.movieImgUrl==='string'&&film.movieImgUrl.startsWith('https://images.bigbrothers.co.kr/')?film.movieImgUrl:null};
      if(validRow(row))rows.push(row);
    }
  }
  return rows;
}
function pyeongtaekShows(data,day){
  const rows=[];
  for(const film of data.now||[]){
    const releaseDate=film.releaseDate?.replaceAll('.','-');
    if(film.isVisible!==true||film.status!=='현재 상영중'||!/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)||releaseDate>day)continue;
    const weekly=film.showtimesSchedule;
    // A free-text exception without a structured weekday rule cannot be safely resolved.
    if(film.note||(film.scheduleNote&&!weekly?.length))continue;
    const times=weekly?.length?weekly.filter(rule=>rule.days.split(/\s*·\s*/).includes(weekday(day))).flatMap(rule=>rule.times):film.showtimes;
    for(const time of times||[]){
      const row={title:film.titleKr,time,releaseDate,rating:movieRating(film.rating),runtime:Number(film.meta?.match(/(\d+)분/)?.[1])||null};
      if(validRow(row))rows.push(row);
    }
  }
  return rows;
}
// Jayuro prints ranges such as "31일(목) - 1월 3일". The missing month
// is implied by the other endpoint, not by the requested screening date.
function jayuroPrintedDay(label,day,releaseDate){
  const range=/^(?:(\d{1,2})월\s*)?(\d{1,2})일\s*(?:\(([일월화수목금토])(?:요일)?\)|([일월화수목금토])요일)?(?:\s*[-~～–]\s*(?:(\d{1,2})월\s*)?(\d{1,2})일\s*(?:\(([일월화수목금토])(?:요일)?\)|([일월화수목금토])요일)?)?$/.exec(label);
  if(!range)return null;
  const [,sm,sd,sw,swLong,em,ed,ew,ewLong]=range;
  if(!sm&&!em)return false; // no calendar month: do not infer from weekday alone
  const startMonth=sm?+sm:(+sd>+ed?(+em+10)%12+1:+em);
  const endMonth=em?+em:(ed&&+ed<+sd?startMonth%12+1:startMonth);
  const date=(y,m,d)=>{
    if(m<1||m>12||+d<1||+d>31)return null;
    const value=new Date(Date.UTC(y,m-1,+d));
    return value.getUTCMonth()===m-1&&value.getUTCDate()===+d?value:null;
  };
  const age=Date.parse(day)-Date.parse(releaseDate);
  if(!(age>=0&&age<=180*86400000))return false;
  const requested=Date.parse(day),year=Number(day.slice(0,4));
  return [year-1,year].some(y=>{
    const first=date(y,startMonth,sd),last=date(y+Number(endMonth<startMonth),endMonth,ed||sd);
    if(!first||!last||last<first||last-first>6*86400000)return false;
    const w1=sw||swLong,w2=ew||ewLong;
    return (!w1||weekdays[first.getUTCDay()]===w1)&&(!w2||weekdays[last.getUTCDay()]===w2)&&+first<=requested&&requested<=+last;
  });
}
function jayuroShows(html,day,{future=false}={}){
  const text=lines(html),rows=[];
  let film=null,inTimes=false,inDay=false;
  const compact=s=>s.replace(/\s/g,'');
  for(let i=0;i<text.length;i++){
    const line=text[i],previous=text[i-1]||'';
    // Some title cards wrap the film name or "상영중" onto another line.
    const split=/^상영(?:중|예정작)$/.test(line)&&previous.endsWith(':');
    const heading=/^(.{1,120}?)\s*:\s*(상영중|상영예정작)$/.exec(split?previous+' '+line:line);
    if(heading){
      const start=i-Number(split);
      const titles=[heading[1].trim()];
      for(let n=1;n<=2&&start-n>=0;n++)titles.push(text.slice(start-n,start).join(' ')+' '+heading[1].trim());
      film=heading[2]==='상영중'?{titles}:null;
      inTimes=false;inDay=false;continue;
    }
    if(!film)continue;
    const release=/^개봉\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/.exec(line);
    if(release)film.releaseDate=[release[1],release[2].padStart(2,'0'),release[3].padStart(2,'0')].join('-');
    if(!inTimes&&film.releaseDate){
      // Require the published schedule heading to repeat the film title;
      // choose the longest exact whitespace-insensitive match on both sides.
      const repeated=film.titles.slice().reverse().find(title=>
        [0,1,2].some(n=>i>=n&&compact(text.slice(i-n,i+1).join(' '))===compact(title)));
      if(repeated){film.title=repeated;inTimes=true;continue;}
    }
    if(!inTimes||!film.releaseDate||film.releaseDate>day)continue;
    const printed=jayuroPrintedDay(line,day,film.releaseDate);
    if(printed!==null){inDay=printed;continue;}
    const range=/^([일월화수목금토])(?:요일)?(?:\s*[-~]\s*([일월화수목금토]))?요일$/.exec(line);
    if(range){
      const first=weekdays.indexOf(range[1]),last=weekdays.indexOf(range[2]||range[1]);
      inDay=!future&&(weekdays.indexOf(weekday(day))-first+7)%7<=(last-first+7)%7;continue;
    }
    const time=/^\d+회\s*:\s*(AM|PM)\s*(\d{1,2})시\s*(\d{1,2})분$/i.exec(line);
    if(!time){inDay=false;continue;}
    const row={title:film.title,releaseDate:film.releaseDate,time:clock(time[1],time[2],time[3])};
    if(inDay&&validRow(row))rows.push(row);
  }
  return rows;
}
function inPrintedRange(label,day){
  const range=/^(\d{1,2})\.(\d{1,2})\(([일월화수목금토])\)(?:\s*[-~]\s*(\d{1,2})\.(\d{1,2})\(([일월화수목금토])\))?$/.exec(label);
  if(!range)return false;
  const [,m,d,w,em=m,ed=d,ew=w]=range;
  const year=Number(day.slice(0,4)),md=(y,m,d)=>[y,m.padStart(2,'0'),d.padStart(2,'0')].join('-');
  return [year-1,year].some(y=>{
    const start=md(y,m,d),end=md(y+Number(+em<+m),em,ed);
    return start<=day&&day<=end&&Date.parse(end)-Date.parse(start)<=7*86400000&&weekday(start)===w&&weekday(end)===ew;
  });
}
async function gangneungShows(t,html,day,note,load){
  const releases=new Map();
  try{
    const films=lines((await load(new URL('../now/now.html',t.scheduleUrl).href)).html).join('\n');
    for(const m of films.matchAll(/^\[\s*([^\]]+?)\s*\][^\n]*상영중\s*\n등급\s*\n[^\n]+\n개봉일\s*\n(\d{4}\.\d{2}\.\d{2})/gm)){
      releases.set(m[1].replace(/\s/g,''),m[2].replaceAll('.','-'));
    }
  }catch{ /* A reviewed date range can independently anchor the printed table. */ }
  const rows=[];
  for(const table of clean(html).matchAll(/<h4>\s*\[\s*([^\]]+?)\s*\][^<]*<\/h4>\s*<table\b[^>]*>([\s\S]*?)<\/table>/gi)){
    const title=table[1].trim(),releaseDate=releases.get(title.replace(/\s/g,''));
    const age=Date.parse(day)-Date.parse(releaseDate);
    for(const tr of table[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
      const cells=[...tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(c=>plainText(c[1]));
      if(!inPrintedRange(cells[0],day)||(!(age>=0&&age<=180*86400000)&&cells[0]!==note?.heading))continue;
      for(const cell of cells.slice(1)){
        const time=/^(am|pm)\s*(\d{1,2}):(\d{2})$/i.exec(cell);
        if(!time)continue;
        const row={title,time:clock(time[1],time[2],time[3]),releaseDate};if(validRow(row))rows.push(row);
      }
    }
  }
  return rows;
}
function undatedShows(id,html){
  const text=lines(html).join('\n'),rows=[];
  const candidates=id==='pocheon'?text.matchAll(/^\d+회\s*(\d{1,2}):(\d{2})\s*\((pm|am)\)\s*\n([^\n]+)/gim):
    text.matchAll(/^\d+\s*회\s+(.+?)\s+(pm|am)\s*(\d{1,2}):(\d{2})$/gim);
  for(const match of candidates){
    const row=id==='pocheon'?{title:match[4],time:clock(match[3],match[1],match[2])}:{title:match[1],time:clock(match[2],match[3],match[4])};
    if(validRow(row))rows.push(row);
  }
  return rows;
}
function readImage(bytes){
  return new Promise((resolve,reject)=>{
    const child=execFile('tesseract',['stdin','stdout','-l','kor+eng','--psm','11','tsv'],{timeout:20000,maxBuffer:2000000,windowsHide:true},(err,stdout)=>err?reject(err):resolve(stdout));
    child.stdin.on('error',()=>{});child.stdin.end(bytes);
  });
}
// Bind OCR text to the printed date and to the three columns on the same numbered row.
export function jejuImageShows(tsv,day,titles){
  const lines=new Map();
  for(const rec of tsv.split(/\r?\n/)){
    const [level,page,block,paragraph,line,,left,top,width,height,confidence,word]=rec.split('\t');
    if(level!=='5'||!word)continue;
    const key=[page,block,paragraph,line].join('/'),cell=lines.get(key)||{text:'',x:+left,y:+top+(+height)/2,h:+height,confidence:100};
    cell.text+=word.replace(/\s/g,'');cell.confidence=Math.min(cell.confidence,+confidence);lines.set(key,cell);
  }
  const cells=[...lines.values()], [year,m,d]=day.split('-');
  const stamp=year+Number(m)+'월'+Number(d)+'일('+weekday(day)+')상영시간표';
  if(!cells.some(c=>c.text.replace(/[.'’년]/g,'')===stamp&&c.confidence>=70))return [];
  const heading=cells.find(c=>c.text==='상영시작'),film=cells.find(c=>c.text==='영화');
  if(!heading||!film||heading.x>=film.x||Math.abs(heading.y-film.y)>heading.h)return [];
  const body=cells.filter(c=>c.y>heading.y+heading.h);
  const numbers=body.filter(c=>c.x<heading.x&&/^\d+회$/.test(c.text)).sort((a,b)=>a.y-b.y);
  const clocks=body.filter(c=>/^(저녁|오후)\d{1,2}시(?:\d{1,2}분)?$/.test(c.text));
  if(numbers.length!==clocks.length)return [];
  const rows=[];
  for(const [i,n] of numbers.entries()){
    if(parseInt(n.text)!==i+1||n.confidence<75)return [];
    const onRow=c=>Math.abs(c.y-n.y)<n.h;
    const times=clocks.filter(c=>onRow(c)&&c.x>n.x&&c.x<film.x);
    const movies=body.filter(c=>onRow(c)&&c.x>heading.x&&titles.has(c.text));
    if(times.length!==1||movies.length!==1||movies[0].x<=times[0].x||Math.min(times[0].confidence,movies[0].confidence)<80)return [];
    const parts=/^(?:저녁|오후)(\d{1,2})시(?:(\d{1,2})분)?$/.exec(times[0].text);
    const row={title:titles.get(movies[0].text),time:clock('pm',parts[1],parts[2]||'00')};
    if(!validRow(row))return [];
    rows.push(row);
  }
  return rows;
}
async function jejuProgram(html,day,note,load){
  const label=Number(day.slice(5,7))+'.'+Number(day.slice(8))+'('+weekday(day)+'요일)';
  const articles=[...clean(html).matchAll(/<a\b[^>]*href="(http:\/\/www\.driveinjeju\.com\/bbs\/board\.php\?bo_table=movita&amp;wr_id=\d+)"[^>]*>([\s\S]*?)<\/a>/gi)]
    .filter(m=>plainText(m[2]).replace(/\s/g,'').startsWith(label));
  if(articles.length!==1)return {missingNotice:articles.length===0};
  const noticeUrl=articles[0][1].replace('&amp;','&'), title=plainText(articles[0][2]);
  const article=(await load(noticeUrl)).html;
  if(plainText(/<h1>([\s\S]*?)<\/h1>/i.exec(article)?.[1]||'')!==title)return {missingNotice:true};
  const source={noticeUrl,reason:'imageNotice'};
  const imageUrl=article.match(/<img\s+itemprop="image"\s+content="(https?:\/\/www\.driveinjeju\.com\/data\/file\/movita\/[\w.-]+)"/i)?.[1];
  if(!imageUrl)return source;
  try{
    const image=await load(imageUrl);
    if(note?.image===imageUrl&&note.noticeUrl===noticeUrl&&createHash('sha256').update(image.bytes).digest('hex')===note.sha256)return {noticeUrl,shows:note.shows};
    const board=(await load('http://www.driveinjeju.com/bbs/board.php?bo_table=nowon')).html;
    const titles=new Map(lines(board).map(line=>/^(.{1,120}?)\s*\(현재상영중\)$/.exec(line)).filter(Boolean).map(m=>[m[1].replace(/\s/g,''),m[1].trim()]));
    const shows=jejuImageShows(await readImage(image.bytes),day,titles);
    return shows.length?{noticeUrl,shows}:source;
  }catch{return source;}
}
async function choiProgram(html,day,load) {
  const links=new Map();
  for(const match of clean(html).matchAll(/<a\b[^>]*\shref="(\/product\/[^"#?]+)(?:\?[^"#]*)?"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const name=plainText(match[2]).replace(/\s+/g,' ').trim();
    if(/^\d+회차\s+\d{1,2}:\d{2}\s+\S/.test(name))links.set(new URL(match[1],'https://choicinema.kr').href,name);
  }
  if(!links.size)return {reason:'noDatedProgram'};
  const shows=[];
  let parsedAll=true,failed=false;
  for(const [url,name] of links) {
    let page;
    try{page=(await load(url)).html;}catch{failed=true;continue;}
    const [,time,title]=/^\d+회차\s+(\d{1,2}:\d{2})\s+(.+)$/.exec(name);
    const release=plainText(page).match(/개봉\s*[:：]\s*(\d{4})\.(\d{2})\.(\d{2})/);
    const age=release?(Date.parse(day)-Date.parse(release.slice(1).join('-')))/86400000:NaN;
    let parsed=false;
    for(const tag of page.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      let product;
      try{product=JSON.parse(tag[1]);}catch{continue;}
      if(product?.['@type']!=='ProductGroup'||product.name?.replace(/\s+/g,' ').trim()!==name)continue;
      for(const variant of product.hasVariant||[]) {
        const props=variant.additionalProperty||[];
        const date=props.find(p=>p.name?.startsWith('상영일자선택'))?.value?.match(/^(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일$/);
        const start=props.find(p=>p.name==='상영시간')?.value?.match(/^(\d{1,2})시\s*(\d{1,2})분/);
        if(!date||!start)continue;
        parsed=true;
        if(Number(day.slice(5,7))!==+date[2]||Number(day.slice(8))!==+date[3])continue;
        // Month/day options omit the year. Only bind them during the film's release window.
        if(date[1] && date[1]!==day.slice(0,4))continue;
        if(!date[1] && !(age>=0&&age<=31)){parsedAll=false;continue;}
        const row={time:time.padStart(5,'0'),title};
        if(row.time===start[1].padStart(2,'0')+':'+start[2].padStart(2,'0')&&validRow(row))shows.push(row);
        else parsedAll=false;
      }
    }
    parsedAll&&=parsed;
  }
  if(failed&&!shows.length)throw Error('Booking page unavailable');
  const noticeUrl=links.size===1?links.keys().next().value:undefined;
  return shows.length?{shows,noticeUrl}:{reason:parsedAll?'noBookingDate':'noDatedProgram',noticeUrl};
}

export async function operatorProgram(t,html,day,note,load,{future=false}={}){
  // Current listings and recurring weekdays have no published end date.
  if(future&&['pyeongtaek','pocheon','starlight'].includes(t.id))return {reason:'noDatedProgram'};
  if(bookingCodes[t.id])return {shows:bookingShows(JSON.parse(html),bookingCodes[t.id],day)};
  if(t.id==='pyeongtaek')return {shows:pyeongtaekShows(JSON.parse(html),day)};
  if(t.id==='jayuro'){
    const shows=jayuroShows(html,day,{future});
    return shows.length?{shows}:future?{reason:'noDatedProgram'}:{shows};
  }
  if(t.id==='gangneung')return {shows:await gangneungShows(t,html,day,note,load)};
  if(t.id==='choi')return choiProgram(html,day,load);
  if(t.id==='jeju')return jejuProgram(html,day,note,load);
  if(t.id==='pocheon'||t.id==='starlight'){
    const listedShows=undatedShows(t.id,html);
    return listedShows.length?{listedShows}:{missingNotice:!/(휴관|상영\s*취소|상영\s*없음)/.test(plainText(html))};
  }
  return {};
}
