import {escapeHtml as e, labels, isStopped, weekDays, koreaDay,currentSchedule,screeningSource,screeningPath} from './model.mjs?v=137edd22d14f';

const paths = {
  share:'<path d="M12 15V3m-4 4 4-4 4 4M6 11H4v10h16V11h-2"/>',
  table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M10 9v11"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  car:'<path d="m5 10 1.7-4h10.6l1.7 4M4 10h16v8H4zM7 18v2m10-2v2M7 14h2m6 0h2"/>',
  film:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 4v16m10-16v16M3 9h4m-4 6h4m10-6h4m-4 6h4"/>',
  slate:'<path d="m3 8 16-5 1 4-16 5zM7 7l3 3m2-5 3 3M4 12h16v8H4z"/>',
  locate:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  fit:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  plus:'<path d="M5 12h14m-7-7v14"/>',minus:'<path d="M5 12h14"/>',
  back:'<path d="m10 5-7 7 7 7m-7-7h17"/>',next:'<path d="m9 5 7 7-7 7"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.1"/>',
  sliders:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H4v13h4"/>',
  phone:'<path d="m5 3 4 1 1 5-2 2a13 13 0 0 0 5 5l2-2 5 1 1 4c-1 3-7 2-12-3S2 5 5 3z"/>',
  radio:'<rect x="3" y="8" width="18" height="13" rx="3"/><path d="m5 8 12-5m-9 9h4m-4 4h4"/><circle cx="16" cy="15" r="2"/>',
  ticket:'<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM15 7v2m0 3v1m0 3v1"/>',
  cup:'<path d="m5 7 2 14h9l2-14M4 7h15M11 7l2-5h4"/>',
  wallet:'<path d="M4 7V5l13-3v5m-13 0h16v13H4zM16 12h4v4h-4z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  thermo:'<path d="M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Z"/><path d="M12 8v9"/>',
  moon:'<path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11z"/>',cloud:'<path d="M6 17a4 4 0 1 1 .5-8 6 6 0 0 1 11.5 1 3.5 3.5 0 0 1 0 7z"/>',snow:'<path d="M12 3v18m-8-14 16 10M4 17 20 7M9 5l3 3 3-3m-6 14 3-3 3 3"/>',
  rain:'<path d="M6 14a4 4 0 1 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6H6Zm1 3-1 3m6-3-1 3m6-3-1 3"/>',
  external:'<path d="M13 4h7v7m0-7L10 14M9 5H4v15h15v-5"/>'
};
export function icon(name) {
  return '<svg class="ico" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
}
export function dateLabel(day) {
  return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short'}).format(new Date(day+'T12:00:00+09:00'));
}
export function dateBasis(day) {
  const weekday=new Intl.DateTimeFormat('ko-KR',{weekday:'short',timeZone:'Asia/Seoul'}).format(new Date(day+'T12:00:00+09:00'));
  return day.slice(5,7)+'월 '+day.slice(8)+'일('+weekday+') 기준';
}
const weekday=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',weekday:'short'});
export function updateDaySelect(select,day,today,describe){
  for(const [index,date] of weekDays(today).entries()){
    const short=index===0?'오늘':Number(date.slice(5,7))+'/'+Number(date.slice(8))+' ('+weekday.format(new Date(date+'T12:00:00Z'))+')';
    const description=describe?.(date);
    const label=description?short+' · '+description:short;
    let option=select.options[index];
    if(!option){option=new Option();select.add(option);}
    if(option.value!==date)option.value=date;
    if(option.text!==label)option.text=label;
    if(date===day){
      select.parentElement.dataset.current=short;
      select.title=label;
    }
  }
  if(select.value!==day)select.value=day;
}
export function venueLinks(t) {
  const destination=t.arrival?.address||(t.arrival?.name?t.city+' '+t.arrival.name:t.address);
  const map=t.arrival?.naverUrl||'https://map.naver.com/p/search/'+encodeURIComponent(destination);
  if(isStopped(t))return {map,url:t.scheduleUrl||t.source,label:'운영 공지 보기'};
  if(t.bookingUrl){
    const booking=['online','both'].includes(t.booking) && t.operation==='open' &&
      ['booking.naver.com','cinema.bigbrothers.co.kr'].includes(new URL(t.bookingUrl).hostname);
    return {map,url:t.bookingUrl,label:booking?'예매하기':'극장 홈페이지'};
  }
  if(t.scheduleUrl)return {map,url:t.scheduleUrl,label:'극장 홈페이지'};
  if(t.phone)return {map,url:'tel:'+t.phone,label:'전화 문의'};
  return {map,url:t.source,label:'등록 정보 보기'};
}
export function noticeUrl(t,s){
  const url=s.noticeUrl||s.operator?.source||t.scheduleUrl;
  return url&&!/(^|\.)kobis\.or\.kr$/.test(new URL(url).hostname)?url:t.bookingUrl;
}
function retainedCheck(s){
  if(s.status!=='confirmed'||!s.lastAttemptFailedAt||!s.checkedAt)return '';
  const sources=[s.operator,s.kobis].filter(source=>source?.lastAttemptFailedAt&&source.shows?.length&&source.checkedAt);
  return sources.length?sources.sort((a,b)=>Date.parse(a.checkedAt)-Date.parse(b.checkedAt))[0].checkedAt:s.checkedAt;
}
export function lastCheckedLabel(s,now){
  const stamp=retainedCheck(s);
  if(!stamp)return '';
  const checked=koreaDay(new Date(stamp));
  const days=(Date.parse(koreaDay(now))-Date.parse(checked))/86400000;
  return days===0?'오늘 확인':days===1?'어제 확인':Number(checked.slice(5,7))+'/'+Number(checked.slice(8))+' 확인';
}
export const checkedTime=value=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
export function scheduleUpdate(t,s,now){
  const label=lastCheckedLabel(s,now);
  if(!label)return '';
  const url=noticeUrl(t,s)||s.source;
  const checked=retainedCheck(s);
  return '<div class="schedule-update"><strong>'+e(label)+'</strong> · 이전 편성 확인 <time datetime="'+e(checked)+'">'+e(checkedTime(checked))+'</time><br>이후 전체 시간표를 다시 확인하지 못했습니다. <a href="'+e(url)+'" target="_blank" rel="noreferrer">공식 시간표 보기 ↗</a></div>';
}
export function statusBadge(t,info) {
  const title={confirmed:info.future?'상영 예정':'오늘 상영',open:'운영 확인',unknown:info.status,stopped:labels.operation[t.operation]}[info.kind];
  return '<span class="state '+info.kind+'">'+e(title)+'</span>';
}
export function miniTags(t) {
  const tags=[{yes:'SUV가능',conditional:'SUV조건부',no:'SUV불가'}[t.suv],
    {online:'온라인예매',onsite:'현장발권',both:'예매·현장발권'}[t.booking],
    {yes:'외부음식OK',conditional:'반입조건부',no:'음식반입불가'}[t.food]].filter(Boolean);
  return tags.map(text=>'<span>#'+e(text)+'</span>').join('');
}
let publishedScreenings=new Set();
export function setPublishedScreenings(paths){publishedScreenings=new Set(Array.isArray(paths)?paths:[]);}
export function theaterPath(id,day,today=koreaDay(),film='',time='',pinnedDay=false) {
  const path='./theaters/'+encodeURIComponent(id)+'/';
  if(!day||!weekDays(today).includes(day)||(day===today&&!film&&!pinnedDay))return path;
  const params=new URLSearchParams({date:day});
  if(film)params.set('film',film);
  if(film&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){
    const page=screeningPath(id,day,time,film);
    if(publishedScreenings.has(page))return page;
    params.set('time',time);
  }
  return path+'week/?'+params;
}
export function card(t,info,day='',program=null,now=new Date()) {
  const street=t.address.split(/\s+/).slice(2).join(' ')||t.address;
  const channel=t.fmFrequency?'FM '+t.fmFrequency:(t.radio?.includes('입장권')?'FM 입장권 안내':null);
  const meta=[street,channel].filter(Boolean).join(' · ');
  const tags=miniTags(t);
  const next=program?program.next:info.next;
  const schedule=currentSchedule(t,day||koreaDay(now));
  const source=screeningSource(schedule,next);
  const freshness=lastCheckedLabel(schedule,now);
  const simultaneous=program?program.shows.filter(row=>row.time===next?.time).length:info.simultaneous;
  const poster=next?.posterUrl?'<span class="listing-poster" aria-hidden="true">'+icon('slate')+'<img class="film-art" src="'+e(next.posterUrl)+'" alt="" width="32" height="44" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>':'';
  const session=next?'<p class="card-session">'+icon('clock')+'<small>'+(program?'검색한 영화':info.future?'첫 회차':'다음 회차')+'</small><b>'+e(next.time)+'</b><span>'+e(simultaneous>1?simultaneous+'편 동시 상영':next.title)+'</span></p>':'<p class="card-meta">'+e(program?program.title+' · 남은 회차 없음':info.summary)+'</p>';
  const film=program&&(program.next||program.shows.at(-1));
  const href=theaterPath(t.id,day||koreaDay(),koreaDay(),film?.title,film?.time,Boolean(day));
  return `<a class="card" href="${e(href)}" data-id="${e(t.id)}"><div class="card-title"><h3>${e(t.name)}</h3>${statusBadge(t,info)}</div>
    <p class="card-meta"><strong>${e(t.city)}</strong> · ${e(meta)}</p>
    ${session||tags?'<div class="listing-program">'+poster+'<div>'+session+(freshness?'<small class="checked-label">'+e(freshness)+'</small> ':'')+(source?'<small class="card-meta">'+e(source)+'</small>':'')+(tags?'<div class="tags">'+tags+'</div>':'')+'</div></div>':''}<span class="card-chevron">${icon('next')}</span></a>`;
}
function currentHeroFor(button) {
  const content=button.closest('#detail-content'),key=content.dataset.detailKey;
  return ()=>content.closest('dialog')?.open&&content.dataset.detailKey===key?content.querySelector('.venue-hero'):null;
}
export async function copyAddress(button) {
  const currentHero=currentHeroFor(button);
  try {
    if(!navigator.clipboard?.writeText) throw Error();
    await navigator.clipboard.writeText(button.dataset.copy);
    const status=currentHero()?.querySelector('.copy-status');
    if(status)status.textContent='주소를 복사했습니다.';
  } catch {
    const hero=currentHero();
    if(!hero)return;
    const node=hero.querySelector('.street');
    const range=document.createRange();range.selectNodeContents(node);
    const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
    hero.querySelector('.copy-status').textContent='선택한 주소를 복사해 주세요.';
  }
}
let toastTimer;
export async function shareTheater(button,name,day=koreaDay(),film=null,pinnedDay=false) {
  const currentHero=currentHeroFor(button);
  const base=document.querySelector('link[rel="canonical"]')?.href || new URL('./',location.href);
  const id=currentHero().querySelector('[data-share]').dataset.share;
  const url=new URL(theaterPath(id,day,koreaDay(),film?.title,film?.time,pinnedDay),base).href;
  function focusTrigger(){
    const hero=currentHero();
    if(!hero)return;
    const row=button.dataset.shareStart&&[...hero.closest('#detail-content').querySelectorAll('[data-share-start]')].find(other=>
      other.dataset.shareStart===button.dataset.shareStart && other.dataset.shareFilm===button.dataset.shareFilm);
    (row||hero.querySelector('[data-share]')).focus();
  }
  const payload={title:name+' | 드라이브인 코리아',url};
  if(film){
    const ended=film.row&&film.status&&!film.hasLater?'남은 회차 없음':'';
    payload.text=[dateLabel(day),name,film.time,film.title,film.status,ended,film.source].filter(Boolean).join(' · ');
  }
  if(typeof navigator.share==='function' && (matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints>0)){
    try {await navigator.share(payload);return;} catch { /* If the sheet closes without sharing, copy the link. */ }
  }
  if(!currentHero())return;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    const status=currentHero()?.querySelector('.copy-status');
    if(!status)return;
    const field=document.createElement('input');
    field.readOnly=true;field.value=url;field.setAttribute('aria-label','공유할 극장 링크');
    const dismiss=document.createElement('button');
    dismiss.type='button';dismiss.textContent='닫기';dismiss.setAttribute('aria-label','링크 복사 안내 닫기');
    dismiss.onclick=()=>{status.replaceChildren();focusTrigger();};
    status.replaceChildren('이 링크를 선택해 복사하세요. ',field,dismiss);field.focus();field.select();
    try {if(!document.execCommand('copy'))return;} catch {return;}
    status.replaceChildren();focusTrigger();
  }
  const toast=document.querySelector('#share-toast');
  clearTimeout(toastTimer);
  toast.textContent='극장 링크가 복사되었습니다. 카카오톡에 붙여넣어 공유해 보세요!';
  toastTimer=setTimeout(()=>{toast.textContent='';},2000);
}

export function handlePosterError(event) {
  if (event.target.matches?.('img.film-art')) event.target.hidden = true;
}

export function pendingProgram(schedule) {
  if(!schedule.pendingShows?.length)return '';
  return '<ul class="posted-program" aria-label="확인 필요 회차">'+schedule.pendingShows.map(row=>
    '<li><time>'+e(row.time)+'</time> '+e(row.title)+' <small class="screening-source">확인 필요 · 극장 시간표 미확인</small></li>').join('')+'</ul>';
}
