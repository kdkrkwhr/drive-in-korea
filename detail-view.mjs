import {activeWeather,currentSchedule,labels,escapeHtml as e,koreaDay,visitInfo,isStopped} from './model.mjs?v=fdda9d4d40ee';
import {icon,dateLabel,statusBadge} from './detail-format.mjs?v=fdda9d4d40ee';
export {dateLabel};

const stamp = value => new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));
const link = (url,text,cls='') => `<a class="${cls}" href="${e(url)}" target="_blank" rel="noreferrer">${text}</a>`;
const source = t => link(t.source,'정보 출처 ↗');
function actionBar(t) {
  const query=encodeURIComponent(t.arrival?.name ? t.city+' '+t.arrival.name : t.address);
  const map=link('https://map.naver.com/p/search/'+query,icon('pin')+'네이버지도에서 보기','map-link');
  let primary;
  if(isStopped(t)) primary=link(t.scheduleUrl||t.source,'운영 공지 보기','primary');
  else if(t.bookingUrl) {
    const bookable=['online','both'].includes(t.booking) && t.bookingUrl!==t.scheduleUrl && t.operation==='open';
    primary=link(t.bookingUrl,bookable?'예매·상영 안내':'극장 홈페이지','primary');
  }
  else if(t.scheduleUrl) primary=link(t.scheduleUrl,'극장 홈페이지','primary');
  else if(t.phone) primary='<a class="primary" href="tel:'+e(t.phone)+'">전화 문의</a>';
  else primary=link(t.source,'등록 정보 보기','primary');
  return '<div class="actions">'+map+primary+'</div>';
}
function weatherCard(t,day,dated) {
  const hours=activeWeather(t,day);
  const weatherLink=link('https://www.weather.go.kr/w/index.do#dong/'+t.lon+'/'+t.lat+'/','기상청 ↗');
  const cells=hours.map(h=>{
    const symbol={cloud:'cloud',clear:'moon',snow:'snow',rain:'rain'}[h.condition] || (h.precip>0?'rain':'thermo');
    const description={rain:'강수',cloud:'흐림·구름',clear:'맑음',snow:'눈',thermo:'기온'}[symbol];
    const precipitation=h.pop!=null?h.pop+'%':h.precip!=null?h.precip+'㎜':'—';
    const precipName=h.pop!=null?'강수 확률':h.precip!=null?'강수량':'강수 정보 없음';
    return `<li><time>${h.at.slice(11,13)==='00'?'24':h.at.slice(11,13)}시</time><span class="weather-icon" role="img" aria-label="${description}">${icon(symbol)}</span><b>${e(h.temp)}°</b><small title="${precipName}" aria-label="${precipName} ${e(precipitation)}">${e(precipitation)}</small></li>`;
  }).join('');
  const provider=t.weather?.provider==='MET Norway'?link('https://api.met.no/','MET Norway')+' · '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0'):'기상청';
  return `<section class="info-box"><div class="section-title"><h3>저녁 날씨</h3><span>19:00 – 24:00</span></div>
    ${cells?'<ul class="weather">'+cells+'</ul><p class="meta">'+provider+' · '+e(stamp(t.weather.issuedAt))+' 발표</p>':'<p class="unavailable">'+(dated?'시간별 예보를 확인할 수 없습니다.':'최신 예보는 기상청에서 확인해 주세요.')+' '+weatherLink+'</p>'}</section>`;
}
function visitorGuide(t) {
  const f=t.facilities||{};
  const items=[['수용 규모',t.capacity?'약 '+t.capacity+'대':null],['입장·주차',t.seatTip],['매점',f.snacks],['배달 수령',f.delivery],['화장실',f.restrooms]];
  const facts=items.filter(([,value])=>value).map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+e(value)+'</dd></div>').join('');
  return facts?'<section class="info-box"><h3>현장 이용 안내</h3><dl class="venue-facts">'+facts+'</dl></section>':'';
}
export function details(t,day=koreaDay(),{staticPage=false,dated=true,now=new Date()}={}) {
  const s=currentSchedule(t,day),info=visitInfo(t,now,day);
  const radio=t.fmFrequency?'FM '+t.fmFrequency:t.radio;
  const rows=[...s.shows].sort((a,b)=>a.time.localeCompare(b.time)).map((row,i)=>
    `<li class="${row===info.next?'upcoming':''}"><time>${e(row.time)}</time><span class="film-entry">${row.posterUrl?'<img src="'+e(row.posterUrl)+'" alt="" loading="lazy" referrerpolicy="no-referrer" width="28" height="40">':''}<span><strong>${e(row.title)}</strong>${row.rating||row.runtime?'<small>'+e([row.rating,row.runtime&&row.runtime+'분'].filter(Boolean).join(' · '))+'</small>':''}</span></span><small>${i+1}회차</small></li>`).join('');
  const condition=(symbol,title,value)=>`<div><dt>${icon(symbol)}${title}</dt><dd>${e(value||'미확인')}</dd></div>`;
  const report=new URL('https://github.com/kdkrkwhr/drive-in-korea/issues/new');
  report.search=new URLSearchParams({title:'[극장 정보 수정] '+t.name,body:'극장: '+t.name+' ('+t.id+')\n수정할 항목(운영 상태 / 요금 / 차량 조건 / 진입구):\n확인일 및 공식 출처:\n변경 내용:\n'});
  return `<div class="detail-scroll"><div class="venue-hero"><p class="venue-meta">${statusBadge(t,info)} <span>${e(t.region)} · ${e(t.city)}</span></p>
    <h2>${e(t.name)}</h2><div class="address"><span class="street">${e(t.address)}</span><button type="button" data-copy="${e(t.address)}" aria-label="주소 복사" title="주소 복사">${icon('copy')}</button><small role="status"></small></div>
    <div class="hero-links">${t.phone?'<a href="tel:'+e(t.phone)+'">'+icon('phone')+'전화걸기</a>':''}${radio?'<span class="fm">'+icon('radio')+e(radio)+'</span>':''}</div>
    ${dated&&!isStopped(t)?'<p class="next">'+(info.next?'다음 회차 <b>'+e(info.next.time)+'</b> '+e(info.next.title):e(info.summary))+'</p>':''}
    ${!isStopped(t)&&t.price?'<p class="visit-cost">'+e(t.price)+(t.suv==='conditional'?' · SUV 조건부 입장':'')+'</p>':''}
    ${info.kind==='unknown'||isStopped(t)?'<p class="meta">기본 정보 확인 '+e(t.checked)+' · '+source(t)+'</p>':''}</div>
    ${(isStopped(t)||t.operation==='unknown')&&t.statusNote?'<p class="venue-status-note">'+e(t.statusNote)+'</p>':''}
    <section class="info-box"><div class="section-title"><h3>오늘의 상영시간표</h3><span>${dated?e(dateLabel(day)):''}</span></div>
    ${rows?'<ol class="showtimes">'+rows+'</ol>':'<p class="unavailable">'+e(isStopped(t)?labels.operation[t.operation]:labels.schedule[s.status])+'</p>'}
    <p class="meta">${s.checkedAt?(s.lastAttemptFailedAt?'재확인 실패 · 마지막 확인 ':'확인 ')+e(stamp(s.checkedAt))+' · ':''}${t.scheduleUrl?link(t.scheduleUrl,'공식 상영 안내 ↗'):source(t)}</p></section>
    ${weatherCard(t,day,dated)}
    <section class="policies"><h3>입장 조건</h3><dl>${condition('car','차량 (SUV)',t.suvNote||labels.suv[t.suv])}${condition('ticket','발권 방식',labels.booking[t.booking])}${condition('cup','음식 반입',labels.food[t.food])}${condition('wallet','관람 요금',t.price)}</dl></section>
    ${!isStopped(t)?visitorGuide(t):''}
    ${t.arrival&&!isStopped(t)?'<p class="arrival">'+icon('pin')+'공식 주차장 · '+e(t.arrival.name)+' '+link(t.arrival.source,'진입 안내 ↗')+'</p>':''}
    <footer class="detail-foot">기본 정보 확인 ${e(t.checked)} · ${source(t)}${t.references?.length?' · '+t.references.map((url,i)=>link(url,'추가 출처 '+(i+1)+' ↗')).join(' · '):''}<br>${link(report.href,'정보 수정 제보 ↗')}${staticPage?'':' · <a href="./theaters/'+e(t.id)+'/">극장 고유 주소 ↗</a>'}</footer></div>${actionBar(t)}`;
}
