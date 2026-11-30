import { activeWeather, currentSchedule, labels, escapeHtml as e, koreaDay, visitInfo, isStopped } from './model.mjs?v=762c63056e76';

export function dateLabel(day) {
  return new Intl.DateTimeFormat('ko-KR', {timeZone:'Asia/Seoul', month:'long', day:'numeric', weekday:'short'}).format(new Date(day+'T12:00:00+09:00'));
}
const stamp = s => new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(s));
const link = (url,text,cls='') => `<a class="${cls}" href="${e(url)}" target="_blank" rel="noreferrer">${e(text)} ↗</a>`;
const about = (t) => link(t.source, '정보 출처');

function actions(t, schedule) {
  const address = 'https://map.naver.com/p/search/'+encodeURIComponent(t.address);
  const phone = t.phone ? `<a href="tel:${e(t.phone)}">전화 확인</a>` : '';
  let primary;
  if (isStopped(t)) primary = link(t.scheduleUrl || t.source, '운영 공지 보기', 'primary');
  else if (schedule.status === 'confirmed' && t.bookingUrl) primary = link(t.bookingUrl, '예매 안내', 'primary');
  else if (t.scheduleUrl) primary = link(t.scheduleUrl, '공식 상영 안내', 'primary');
  else if (phone) primary = phone.replace('<a ', '<a class="primary" ');
  else primary = link(t.source, '등록 정보 확인', 'primary');
  const arrival=t.arrival && !isStopped(t) ? t.arrival : null;
  const route=arrival ? new URL('nmap://route/car') : null;
  if(route) route.search=new URLSearchParams({dlat:String(arrival.lat),dlng:String(arrival.lon),dname:arrival.name,appname:'drive-in-korea'});
  const navigation=route ? `<a class="app-route" href="${e(route.href)}">네이버 앱 길찾기</a>${link(arrival.source,'공식 진입 안내')}` : '';
  return `<div class="actions">${primary}${navigation}${link(address,'네이버 지도에서 주소 보기')}${phone && !primary.includes('tel:') && !isStopped(t) ? phone : ''}</div>`;
}

export function details(t, day=koreaDay(), {staticPage=false,dated=true,now=new Date()}={}) {
  const s=currentSchedule(t,day), info=visitInfo(t,now,day), hours=activeWeather(t,day);
  const field=(a,b)=>`<div><dt>${a}</dt><dd>${e(b||'미확인')}</dd></div>`;
  const rows=s.shows.map(r=>`<li><time>${e(r.time)}</time><b>${e(r.title)}</b></li>`).join('');
  const report=new URL('https://github.com/kdkrkwhr/drive-in-korea/issues/new');
  report.search=new URLSearchParams({title:'[극장 정보 수정] '+t.name,body:'극장: '+t.name+' ('+t.id+')\n수정할 항목(운영 상태 / 요금 / 차량 조건 / 진입구):\n확인일 및 공식 출처:\n변경 내용:\n'});
  const next=info.next ? `<span>다음 회차</span> <time>${e(info.next.time)}</time> <b>${e(info.next.title)}</b>` : e(info.summary);
  return `<p class="venue-meta"><span class="state ${info.kind}">${e(info.status)}</span> ${e(t.city)}</p>
    <h2>${e(t.name)}</h2>
    ${dated && !isStopped(t) ? `<p class="next">${next}</p>` : ''}
    ${isStopped(t)||info.kind==='unknown' ? `<p class="meta">기본 정보 확인 ${e(t.checked)} · ${about(t)}</p>` : ''}
    ${!isStopped(t) ? `<p class="essentials"><strong>${e(t.price||'요금 미확인')}</strong><span>${e(t.suvNote||labels.suv[t.suv])}</span></p>` : ''}
    ${actions(t,s)}
    <p class="address">${e(t.address)}${t.arrival&&!isStopped(t)?`<br>내비 목적지 · ${e(t.arrival.name)} <small>(${e(t.arrival.checked)} 확인)</small>`:''}</p>
    <section><h3>${dated?e(dateLabel(day))+' ':''}상영시간표</h3>${rows?`<ul class="showtimes">${rows}</ul>`:`<p>${e(isStopped(t)?labels.operation[t.operation]:labels.schedule[s.status])}</p>`}
    <div class="meta">${s.checkedAt?(s.lastAttemptFailedAt?'재확인 실패 · 마지막 확인 ':'확인 ')+e(stamp(s.checkedAt))+' · ':''}${t.scheduleUrl?link(t.scheduleUrl,'극장 상영 안내'):about(t)}</div></section>
    <section><h3>입장 조건</h3><dl>${field('운영 상태',labels.operation[t.operation])}${field('관람 요금',t.price)}${field('SUV 입장',t.suvNote||labels.suv[t.suv])}${field('발권',labels.booking[t.booking])}${field('음식 반입',labels.food[t.food])}${field('라디오',t.radio)}</dl></section>
    <section><h3>저녁 날씨 <small>${dated?e(day)+' · ':''}19시 ~ 다음 날 0시</small></h3>${hours.length?`<ul class="weather">${hours.map(h=>`<li><span>${h.at.slice(11,13)}시</span><b>${e(h.temp)}°</b><small>강수 ${h.pop!=null?e(h.pop)+'%':h.precip!=null?e(h.precip)+' mm':'—'}</small></li>`).join('')}</ul><p class="meta">${t.weather.provider==='MET Norway'?link('https://api.met.no/','MET Norway')+' · '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0'):'기상청'} · 발표 ${e(stamp(t.weather.issuedAt))}</p>`:'<p>이 날짜에 수집된 시간별 예보가 없습니다.</p>'}${link('https://www.weather.go.kr/w/index.do#dong/'+t.lon+'/'+t.lat+'/','기상청 지역 예보')}</section>
    <div class="detail-foot">기본 정보 확인 ${e(t.checked)} · ${about(t)} · ${link(report.href,'정보 수정 제보')}${staticPage?'':` · <a href="./theaters/${e(t.id)}/">극장 고유 주소</a>`}</div>`;
}
