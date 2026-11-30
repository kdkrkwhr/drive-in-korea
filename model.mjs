export const labels = {
  operation: { open: '운영 확인', paused: '휴업', closed: '폐업', unknown: '운영 확인 필요' },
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

export function currentSchedule(theater, day = koreaDay()) {
  const daily = theater.schedule?.date===day?theater.schedule:theater.upcomingSchedules?.find(s=>s.date===day);
  const missing = {date:day, status:'unavailable', shows:[], checkedAt:null};
  if (!daily || daily.date !== day || theater.operation === 'closed' || theater.operation === 'paused') return missing;
  if (!Object.hasOwn(labels.schedule,daily.status) || !Array.isArray(daily.shows)) return missing;
  if (daily.status === 'confirmed' && (!daily.shows.length || !daily.shows.every(validRow) || !daily.checkedAt || !daily.source)) return missing;
  return { ...daily, shows:daily.status === 'confirmed' ? daily.shows : [] };
}

export function isStopped(theater) {
  return ['paused', 'closed'].includes(theater.operation);
}

export function visitInfo(theater, now = new Date(), day = koreaDay(now)) {
  const schedule = currentSchedule(theater, day);
  const minute = new Date(now.getTime() + 9 * 3600000).toISOString().slice(11, 16);
  const today=koreaDay(now),future=day>today;
  const next=schedule.shows.filter(row=>future||(day===today&&row.time>minute)).sort((a,b)=>a.time.localeCompare(b.time))[0];
  if (isStopped(theater)) return {kind:'stopped', status:labels.operation[theater.operation], summary:'운영 공지를 확인해 주세요.'};
  if (schedule.status === 'confirmed') {
    return {kind:'confirmed',status:future?'상영 예정':'오늘 상영 확인',future,next,summary:next ? next.time + ' ' + next.title : '오늘 남은 회차 없음'};
  }
  return {kind:theater.operation === 'open' ? 'open' : 'unknown', status:labels.operation[theater.operation], summary:labels.schedule[schedule.status]};
}

export function matches(t, {q='', region='', suv='', booking='', food='', tonight=false, stopped=false}, day = koreaDay()) {
  const compact = s => s.toLowerCase().replace(/\s/g,'');
  const schedule = currentSchedule(t, day);
  const haystack = [t.name, t.city, t.region, t.address, ...schedule.shows.map(row => row.title)];
  const inRegion = !region || t.region === region || (region === '호남·제주' && ['호남','제주'].includes(t.region));
  return (stopped || !isStopped(t)) && (!q || compact(haystack.join(' ')).includes(compact(q))) &&
    inRegion && (!suv || (suv === 'admit' ? ['yes','conditional'].includes(t.suv) : t.suv === suv)) &&
    (!booking || t.booking === booking || (t.booking === 'both' && ['online','onsite'].includes(booking))) &&
    (!food || t.food === food) && (!tonight || schedule.status === 'confirmed');
}

export function activeWeather(t, day = koreaDay()) {
  if (t.weather?.date !== day) return [];
  const allowed = eveningSlots(day);
  return (t.weather.hours || []).filter(h => allowed.includes(h.at));
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
