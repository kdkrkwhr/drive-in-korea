import { activeWeather, currentSchedule, labels, escapeHtml as e, koreaDay } from './model.mjs?v=ef0489c0e8c7';

export function dateLabel(day) {
  return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short'}).format(new Date(day+'T12:00:00+09:00'));
}
const stamp = s => new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(s));
const link=(url,text,cls='')=>`<a class="${cls}" href="${e(url)}" target="_blank" rel="noreferrer">${e(text)} ↗</a>`;
export function details(t, day=koreaDay(), {staticPage=false,dated=true}={}) {
  const s=currentSchedule(t,day), hours=activeWeather(t,day);
  const field=(a,b)=>`<div><dt>${a}</dt><dd>${e(b||'미확인')}</dd></div>`;
  const map='https://map.naver.com/p/search/'+encodeURIComponent(t.address);
  const stopped=['paused','closed'].includes(t.operation);
  const rows=s.shows.map(r=>`<li><time>${e(r.time)}</time><b>${e(r.title)}</b></li>`).join('');
  const msg=stopped?labels.operation[t.operation]:labels.schedule[s.status];
  return `<p class="kicker">${e(t.region)} · ${e(t.city)}</p><h2>${e(t.name)}</h2><p class="address">${e(t.address)}</p>
    <div class="actions">${link(map,'네이버 지도에서 길찾기','primary')}${t.bookingUrl&&!stopped?link(t.bookingUrl,'예매 안내','secondary'):''}${t.phone?`<a class="secondary" href="tel:${e(t.phone)}">전화 문의</a>`:''}</div>
    <section><h3>${dated?(staticPage?e(day.slice(0,4))+'년 ':'')+e(dateLabel(day))+' ':''}상영시간표</h3>${rows?`<ul class="showtimes">${rows}</ul>`:`<p>${e(msg)}${s.status==='unavailable'&&!stopped?' · 방문 전 극장 공지를 확인해 주세요.':''}</p>`}
    <div class="meta">${s.checkedAt?(s.lastAttemptFailedAt?'재확인 실패 · 마지막 확인 ':'확인 ')+e(stamp(s.checkedAt))+' · ':''}${t.scheduleUrl?link(t.scheduleUrl,'극장 상영 안내'):link(t.source,'등록 자료')}</div></section>
    <section><h3>입장 조건</h3><dl>${field('운영 상태',labels.operation[t.operation])}${field('관람 요금',t.price)}${field('SUV 입장',t.suvNote||labels.suv[t.suv])}${field('발권',labels.booking[t.booking])}${field('음식 반입',labels.food[t.food])}${field('라디오',t.radio)}${t.phone?field('전화번호',t.phone):''}</dl></section>
    <section><h3>저녁 날씨 <small>${dated?e(day)+' · ':''}19시 ~ 다음 날 0시</small></h3>${hours.length?`<ul class="weather">${hours.map(h=>`<li><span>${h.at.slice(11,13)}시</span><b>${e(h.temp)}°</b><small>강수 ${h.pop!=null?e(h.pop)+'%':h.precip!=null?e(h.precip)+' mm':'—'}</small></li>`).join('')}</ul><p class="meta">${t.weather.provider==='MET Norway'?link('https://api.met.no/','MET Norway')+' · '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0'):'기상청'} · 발표 ${e(stamp(t.weather.issuedAt))}</p>`:'<p>이 날짜에 수집된 시간별 예보가 없습니다.</p>'}${link('https://www.weather.go.kr/w/index.do#dong/'+t.lon+'/'+t.lat+'/','기상청 지역 예보')}</section>
    <div class="detail-foot">기본 정보 출처 확인일 ${e(t.checked)} · ${link(t.source,'자료 보기')}${staticPage?'':` · <a href="./theaters/${e(t.id)}/">극장 페이지 열기</a>`}</div>`;
}

