export const labels = {
  operation: { open: '운영 확인', paused: '휴업', closed: '폐업', unknown: '영업 미확인' },
  schedule: { confirmed: '상영 확인', none: '상영 없음', unpublished: '시간표 미공지', unavailable: '시간표 확인 필요' },
  suv: { yes: 'SUV 가능', conditional: 'SUV 조건부', no: 'SUV 불가', unknown: 'SUV 미확인' },
  booking: { online: '온라인 예매', both: '예매·현장 발권', onsite: '현장 발권', unknown: '예매 방식 미확인' },
  food: { yes: '외부 음식 가능', conditional: '반입 조건 있음', no: '외부 음식 불가', unknown: '반입 미확인' }
};

export function koreaDay(now = new Date()) {
  return new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
}

export function weekDays(first=koreaDay()) {
  const start=Date.parse(first+'T00:00:00Z');
  return Array.from({length:7},(_,i)=>new Date(start+i*86400000).toISOString().slice(0,10));
}

export function eveningSlots(day) {
  const midnight = new Date(day + 'T00:00:00Z');
  midnight.setUTCDate(midnight.getUTCDate() + 1);
  return [19, 20, 21, 22, 23].map(hour => day + 'T' + hour + ':00').concat(midnight.toISOString().slice(0, 10) + 'T00:00');
}

export function validRow(row) {
  return row && typeof row.title === 'string' && row.title.trim().length > 0 && row.title.length <= 120 && /^([01]\d|2[0-3]):[0-5]\d$/.test(row.time);
}

// Narrow review only: the 29 repeated 17:00 KOBIS-only listings in the Dec 16 snapshot.
const reviewedTheaters=new Set(['blumacine','jeju','pocheon','pyeongtaek','yongbongsan']);
export function reviewSchedule(theaterId, daily) {
  if (!daily || !reviewedTheaters.has(theaterId) || daily.date < (theaterId==='jeju'?'2026-12-18':'2026-12-17') ||
      daily.date > '2026-12-22' || daily.status!=='confirmed' || daily.kobis?.status!=='listed' || !Array.isArray(daily.shows)) return daily;
  const pending=daily.shows.filter(row=>row.title==='스틸레이' && row.time==='17:00' &&
    daily.kobis.shows?.some(k=>k.kobisMovieCode==='20265383' && k.time===row.time && sameFilm(k.title,row.title)) &&
    !(daily.operator?.status==='confirmed' && daily.operator.date===daily.date &&
      daily.operator.shows?.some(s=>s.time===row.time && sameFilm(s.title,row.title))));
  if (!pending.length) return daily;
  const shows=daily.shows.filter(row=>!pending.includes(row));
  return {...daily,shows,pendingShows:pending,...(!shows.length?{status:'unavailable',reason:'reviewPending'}:{})};
}

export function currentSchedule(theater, day = koreaDay()) {
  const raw = theater.schedule?.date===day?theater.schedule:theater.upcomingSchedules?.find(s=>s.date===day);
  const daily=reviewSchedule(theater.id,raw);
  const missing = {date:day, status:'unavailable', shows:[], checkedAt:null};
  if (!daily || daily.date !== day || theater.operation === 'closed' || theater.operation === 'paused') return missing;
  if (!Object.hasOwn(labels.schedule,daily.status) || !Array.isArray(daily.shows)) return missing;
  if (daily.status === 'confirmed' && (!daily.shows.length || !daily.shows.every(validRow) || !daily.checkedAt || !daily.source)) return missing;
  return { ...daily, shows:daily.status === 'confirmed' ? daily.shows : [] };
}

export function isStopped(theater) {
  return ['paused', 'closed'].includes(theater.operation);
}

export function scheduleMessage(schedule) {
  if (schedule.status === 'none' || schedule.status === 'unpublished') return labels.schedule[schedule.status];
  if (schedule.reason === 'reviewPending') return labels.schedule.unavailable;
  if (schedule.reason === 'undatedProgram') return '게시 시간표 · 적용 날짜 미표기';
  if (schedule.reason === 'imageNotice') return '이미지 시간표 · 원문에서 확인';
  if (schedule.operator?.reason === 'sourceError' || schedule.reason === 'sourceError') return '시간표 출처 연결 실패';
  if (schedule.reason === 'noDirectoryMatch') return '영진위 지역 목록에서 지점 미확인';
  if (schedule.reason === 'noBookingDate') return '공식 예매처에 선택일 회차 미게시';
  if (schedule.reason === 'noDatedProgram') return schedule.kobis?.status === 'empty'
    ? '영진위에 선택일 회차 미등록' : '공식 안내에서 선택일 회차 미확인';
  return schedule.reason === 'noSource' ? '공개 시간표 출처 미확인' : '극장 문의';
}

export function startedLabel(row,day,now) {
  const elapsed=now.getTime()-Date.parse(day+'T'+row.time+':00+09:00');
  if(elapsed<0)return '';
  return !row.runtime?'시작됨':elapsed<row.runtime*60000?'상영 중':'상영 종료';
}
export function filmSelection(program,day,now) {
  if(!program)return null;
  const invitation=program.invitation;
  const row=invitation?invitation.show:program.next||program.shows.at(-1);
  return {row,title:invitation?.title||row?.title||program.title,time:invitation?.time||row?.time,
    status:row?startedLabel(row,day,now):'확인된 회차 없음',shared:Boolean(invitation),hasLater:Boolean(program.next)};
}
export function remainingShows(shows,now,day) {
  const koreaTime=new Date(now.getTime()+9*3600000).toISOString();
  const today=koreaTime.slice(0,10),minute=koreaTime.slice(11,16);
  return shows.filter(row=>day>today||(day===today&&row.time>minute)).sort((a,b)=>a.time.localeCompare(b.time));
}
const nextShow=(shows,now,day)=>remainingShows(shows,now,day)[0];
const compact=s=>s.normalize('NFC').toLowerCase().replace(/\s/g,'');
export const sameFilm=(a,b)=>compact(a)===compact(b);
export function screeningPath(id,day,time,title){
  // A time can have two different films. Keep even long Korean titles inside a portable filename.
  let hash=0xcbf29ce484222325n;
  for(const letter of compact(title))hash=BigInt.asUintN(64,(hash^BigInt(letter.codePointAt(0)))*0x100000001b3n);
  return './theaters/'+encodeURIComponent(id)+'/sessions/'+day+'-'+time.replace(':','')+'-'+hash.toString(36)+'/';
}
export function screeningSource(schedule,row){
  if(!row||!schedule)return '';
  if(!schedule.kobis){
    // Older daily snapshots retain the theater timetable URL without per-provider records.
    const legacy=/^https:\/\/(?:www\.)?kobis\.or\.kr\/kobis\/business\/mast\/thea\/findTheaterSchedule\.do(?:\?|$)/.test(schedule.source||'');
    return legacy?'영진위 편성':'';
  }
  if(schedule.kobis.status!=='listed')return '';
  const same=item=>item.time===row.time&&sameFilm(item.title,row.title);
  if(!schedule.kobis.shows?.some(same)||schedule.operator?.shows?.some(same))return '';
  return schedule.operator?.status==='confirmed'?'영진위 편성 · 극장 공지 미기재':'영진위 편성';
}
function matchingFilmRows(theater,query,schedule,exactFilm=false) {
  const needle=compact(query||'');
  if(!needle)return null;
  if(exactFilm)return schedule.shows.filter(row=>compact(row.title)===needle);
  const places=[theater.name,theater.city,theater.region,theater.address].filter(Boolean).map(compact);
  const terms=query.trim().split(/\s+/).map(compact);
  const filmTerms=terms.filter(term=>!places.some(place=>place.includes(term))).join('');
  // A pure place search includes every start. A mixed search must match one actual film title.
  if(!filmTerms)return null;
  return schedule.shows.filter(row=>compact(row.title).includes(filmTerms));
}
export function matchingProgram(theater,query,schedule,now,day,exactFilm=false) {
  const rows=matchingFilmRows(theater,query,schedule,exactFilm);
  if(!rows)return null;
  const films=rows.sort((a,b)=>a.time.localeCompare(b.time));
  return films.length?{shows:films,next:nextShow(films,now,day),title:films[0].title}:null;
}
export function visitInfo(theater, now = new Date(), day = koreaDay(now)) {
  const schedule = currentSchedule(theater, day);
  const future=day>koreaDay(now),next=nextShow(schedule.shows,now,day);
  if (isStopped(theater)) return {kind:'stopped', status:labels.operation[theater.operation], summary:'운영 공지를 확인해 주세요.'};
  if (schedule.status === 'confirmed') {
    const simultaneous=next?schedule.shows.filter(row=>row.time===next.time).length:0;
    return {kind:'confirmed',status:future?'상영 예정':'오늘 상영 확인',future,next,simultaneous,summary:next ? next.time + ' ' + (simultaneous>1?simultaneous+'편 동시 상영':next.title) : '오늘 남은 회차 없음'};
  }
  let summary=scheduleMessage(schedule);
  if(schedule.reason==='undatedProgram' && schedule.listedShows?.length) {
    summary+=' · '+schedule.listedShows.map(row=>row.time+' '+row.title).join(' / ');
  }
  return {kind:theater.operation === 'open' ? 'open' : 'unknown', status:theater.programMode === 'event' ? '행사 연계 상영' : labels.operation[theater.operation], summary};
}

export function matches(t, {q='', region='', suv='', booking='', food='', tonight=false, remaining=false, stopped=false, unverified=''}, day = koreaDay(), now = new Date()) {
  const schedule = currentSchedule(t, day);
  const films=matchingFilmRows(t,q,schedule);
  const inRegion = !region || t.region === region || (region === '호남·제주' && ['호남','제주'].includes(t.region));
  const verified = t.operation !== 'unknown' || t.programMode === 'event' || schedule.status === 'confirmed';
  return (verified || unverified === 'on') && (stopped || !isStopped(t)) && (!films || films.length>0) &&
    inRegion && (!suv || (suv === 'admit' ? ['yes','conditional'].includes(t.suv) : t.suv === suv)) &&
    (!booking || t.booking === booking || (t.booking === 'both' && ['online','onsite'].includes(booking))) &&
    (!food || t.food === food) && (!tonight || schedule.status === 'confirmed') && (!remaining || Boolean(nextShow(films||schedule.shows,now,day)));
}

export function activeWeather(t, day = koreaDay()) {
  if (t.weather?.date !== day) return [];
  const allowed = eveningSlots(day);
  return (t.weather.hours || []).filter(h => allowed.includes(h.at));
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
