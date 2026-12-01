import {activeWeather,currentSchedule,labels,escapeHtml as e,koreaDay,visitInfo,isStopped,weekDays,scheduleMessage,startedLabel,filmSelection,screeningSource} from './model.mjs?v=458e40e46bf5';
import {icon,dateLabel,dateBasis,statusBadge,venueLinks,theaterPath,noticeUrl,scheduleUpdate,checkedTime as stamp} from './detail-format.mjs?v=458e40e46bf5';
export {dateLabel};

const link = (url,text,cls='') => `<a class="${cls}" href="${e(url)}" target="_blank" rel="noreferrer">${text}</a>`;
const source = t => link(t.source,'정보 출처 ↗');
function actionBar(t,screeningAction) {
  const {map,url,label}=venueLinks(t);
  const fare=t.price?.match(/차량 1대\s+([\d,]+원(?:부터)?)/)?.[1];
  const caption=screeningAction&&label==='예매하기'?screeningAction:label;
  const action=caption+(fare&&caption==='예매하기'?'<small class="cta-fare">1대 '+e(fare)+'</small>':'');
  const primary=t.phone&&url==='tel:'+t.phone?'<a class="primary" href="'+e(url)+'">'+action+'</a>':link(url,action,'primary');
  const mapLabel=t.arrival?'네이버지도에서 주차장 보기':'네이버지도에서 보기';
  return '<div class="actions">'+link(map,icon('pin')+mapLabel,'map-link')+primary+'</div>';
}
function weatherCard(t,day,dated) {
  const hours=activeWeather(t,day);
  const weatherLink=link('https://www.weather.go.kr/w/index.do#dong/'+t.lon+'/'+t.lat+'/','기상청 ↗');
  const conditions={cloud:['cloud','흐림·구름'],clear:['moon','맑음'],snow:['snow','눈'],rain:['rain','강수']};
  const cells=hours.map(h=>{
    const [symbol,description]=conditions[h.condition]||(h.precip>0?conditions.rain:['thermo','기온']);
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
  const radioNote=t.radio?.replace(/\s/g,'')==='FM'+t.fmFrequency ? null : t.radio;
  const items=[['수용 규모',t.capacity?'약 '+t.capacity+'대':null],['입장·주차',t.seatTip],['FM 청취',radioNote],['배달 수령',f.delivery],['화장실',f.restrooms]];
  const facts=items.filter(([,value])=>value).map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+e(value)+'</dd></div>').join('');
  return facts?'<section class="info-box"><h3>현장 이용 안내</h3><dl class="venue-facts">'+facts+'</dl></section>':'';
}
const ageBadges = {
  '전체관람가':['all','전체'], '12세이상관람가':['12','12'], '15세이상관람가':['15','15'], '청소년관람불가':['adult','청불']
};
function showtimeRow(row,index,context,filmLabel) {
  const {day,next,now,match,schedule,interactive,invited}=context;
  const start=day+'T'+row.time+':00+09:00';
  const imminent=row.time===next?.time;
  const pastLabel=startedLabel(row,day,now),past=Boolean(pastLabel);
  const badge=ageBadges[row.rating];
  const origin=screeningSource(schedule,row);
  const share=interactive?'<button class="share-show" type="button" data-share-start="'+e(row.time)+'" data-share-film="'+e(row.title)+'" aria-label="'+e(row.time+' '+row.title+' 회차 공유')+'" title="이 회차 공유">'+icon('share')+'</button>':'';
  const poster=row.posterUrl?`<img class="film-art" src="${e(row.posterUrl)}" alt="" decoding="async" referrerpolicy="no-referrer" width="38" height="54">`:'';
  return `<li ${row===match?'data-matched-show ':''}${invited&&row===match?'data-invited aria-current="true" ':''}class="${past?'past':imminent?'upcoming':''}">
    <span class="film-entry"><span class="film-poster" aria-hidden="true">${icon('slate')}${poster}</span>
      <span class="film-info"><span class="film-title"><strong>${e(row.title)}</strong>${filmLabel?'<small class="query-film">'+filmLabel+'</small>':''}${badge?`<span class="age age-${badge[0]}" title="${e(row.rating)}" aria-label="${e(row.rating)}">${badge[1]}</span>`:''}</span>
      <small>${index+1}회차${row.runtime?' · '+e(row.runtime)+'분':''}</small>${origin?'<small class="screening-source">'+e(origin)+'</small>':''}</span></span>
    <span class="show-controls"><span class="show-start"><time datetime="${start}">${e(row.time)}</time>${imminent?'<small>'+(day>koreaDay(now)?'첫 회차':'다음 회차')+'</small>':past?'<small class="session-state">'+pastLabel+'</small>':''}</span>${share}</span></li>`;
}
function weekProgram(t,today,day) {
  const rows=weekDays(today).map(date=>{
    const s=currentSchedule(t,date);
    const summary=s.shows.length?s.shows.map(row=>{
      const source=screeningSource(s,row);
      return '<span><time>'+e(row.time)+'</time> '+e(row.title)+(source?'<small class="screening-source">'+e(source)+'</small>':'')+'</span>';
    }).join(''):
      '<small>'+e(scheduleMessage(s))+'</small>'+(!isStopped(t)&&noticeUrl(t,s)?' '+link(noticeUrl(t,s),'극장 공지 보기 ↗'):'');
    return '<div'+(date===day?' class="chosen"':'')+'><dt>'+e(dateLabel(date))+'</dt><dd>'+summary+'</dd></div>';
  });
  return '<details class="week-program"><summary>일주일 시간표</summary><dl>'+rows.join('')+'</dl></details>';
}
function admission(t) {
  const cell=(symbol,title,value,note,sourceUrl)=>`<div><dt>${icon(symbol)}${title}</dt><dd>${e(value||'공개 정보 없음')}${note?'<small>'+e(note)+'</small>':''}${sourceUrl?'<small>'+link(sourceUrl,'요금 안내 ↗')+'</small>':''}</dd></div>`;
  const [price,...rest]=(t.price||'').split(/ · |\.\s+/);
  return `<section class="policies"><h3>입장 조건</h3><dl>
    ${cell('wallet','관람 요금',price,rest.join(' · '),t.priceSource)}
    ${cell('car','차량 (SUV·RV)',labels.suv[t.suv],t.suvNote)}
    ${cell('ticket','발권 방식',labels.booking[t.booking])}
    ${cell('cup','음식·매점',labels.food[t.food],t.facilities?.snacks)}</dl></section>`;
}
function driveThru(t,day,dated){
  const nearby=t.driveThru;
  if(!nearby||isStopped(t))return '';
  const ranked=nearby.stops.filter(s=>!dated||s.dtHours?.[day]!=='휴점').sort((a,b)=>
    (a.seconds??Infinity)-(b.seconds??Infinity)||a.airMeters-b.airMeters||a.name.localeCompare(b.name,'ko'));
  const rows=ranked.slice(0,3).map(s=>{
    const coffee=s.key.startsWith('starbucks-');
    const name=(coffee?'스타벅스 ':'맥도날드 ')+s.name;
    const map='https://map.naver.com/p/search/'+encodeURIComponent(name);
    const km=meters=>(meters/1000).toFixed(1)+'km';
    const route=Number.isFinite(s.seconds)&&Number.isFinite(s.roadMeters)
      ?'차로 약 '+Math.max(1,Math.round(s.seconds/60))+'분 · '+km(s.roadMeters)
      :'직선 '+km(s.airMeters)+' · 주행시간 미확인';
    const hours=coffee?(dated?(s.dtHours?.[day]?'DT '+s.dtHours[day]:'DT 시간 미확인'):'관람일별 DT 운영'):(s.hours?'매장 '+s.hours:'매장 시간 미확인');
    const older=coffee&&dated&&s.dtHours?.[day]&&s.hoursCheckedOn!==nearby.checkedOn?' · '+s.hoursCheckedOn+' 확인':'';
    return '<li><a href="'+e(map)+'" target="_blank" rel="noreferrer" aria-label="'+e(name+' 네이버지도에서 보기')+'"><strong>'+e(name)+'</strong><span class="dt-map">네이버지도 '+icon('external')+'</span></a>'+
      '<p><b>'+e(route)+'</b><span>'+e(hours+older)+'</span></p>'+(s.note?'<small>'+e(s.note)+'</small>':'')+'</li>';
  }).join('');
  const scope='극장 반경 5km · 스타벅스, 맥도날드';
  const empty=nearby.stops.length?'선택한 날짜에는 확인된 매장이 모두 휴점입니다.':'스타벅스·맥도날드 중 반경 5km 안에 확인된 매장이 없습니다.';
  const sourceLinks=link('https://www.starbucks.co.kr/store/store_map.do','스타벅스')+' · '+link('https://www.mcdonalds.co.kr/kor/store/main','맥도날드');
  return '<details class="drive-thru"><summary>'+icon('cup')+'인근 드라이브 스루 <small>'+Math.min(3,ranked.length)+'곳</small>'+icon('next')+'</summary><div>'+
    (rows?'<p class="dt-caption">매장 → 극장 · 예상 주행시간순</p><ul>'+rows+'</ul><p class="dt-caption">'+scope+'<br>교통 상황과 주문 대기시간은 포함하지 않습니다.</p>':'<p class="dt-caption">'+e(empty)+'</p>')+
    '<footer>매장 정보 '+e(nearby.checkedOn)+' 확인 · '+sourceLinks+
    (rows?'<br>경로 OSRM · '+link('https://www.openstreetmap.org/copyright','© OpenStreetMap 기여자')+' · '+link('https://www.openstreetmap.org/fixthemap','지도 수정'):'')+'</footer></div></details>';
}
function radioLabel(t) {
  if (t.fmFrequency) return 'FM <strong>'+e(t.fmFrequency)+'</strong>';
  if (/입장권|당일 배정|현장(?:에서| 안내)|매표 시/.test(t.radio||'')) return 'FM 주파수 현장 안내';
  return '';
}
export function details(t,day=koreaDay(),{staticPage=false,dated=true,now=new Date(),program=null,pinnedDay=false}={}) {
  const s=currentSchedule(t,day),info=visitInfo(t,now,day);
  const scheduleLink=s.noticeUrl||s.source||t.scheduleUrl||t.kobisUrl;
  const update=scheduleUpdate(t,s,now);
  const notice=!isStopped(t)&&!s.shows.length&&noticeUrl(t,s);
  const evidence=[
    s.checkedAt&&!update&&(s.lastAttemptFailedAt?'재확인 실패 · 마지막 확인 ':'확인 ')+e(stamp(s.checkedAt)),
    scheduleLink&&scheduleLink!==notice&&link(scheduleLink,s.noticeUrl?'날짜별 공지 보기 ↗':'상영시간표 출처 ↗'),
    s.evidenceUrl&&link(s.evidenceUrl,'편성 원자료 ↗')
  ].filter(Boolean).join(' · ');
  const radio=radioLabel(t);
  const ordered=[...s.shows].sort((a,b)=>a.time.localeCompare(b.time));
  const selection=filmSelection(program,day,now),matched=selection?.row;
  const supplemental=screeningSource(s,program?matched:info.next)&&s.operator?.status==='confirmed';
  const screeningAction=selection?.shared&&matched&&selection.status?'다른 회차 보기':
    supplemental||(selection?.shared&&!matched)?'회차 확인':null;
  const filmLabel=selection?.shared?'공유한 회차':'검색한 영화';
  const missingStart=selection?.shared&&program.shows.length?
    selection.title+' · 공유한 '+selection.time+' 회차를 확인할 수 없어요. 다른 상영시간을 확인해 주세요.':
    [selection?.time,selection?.title].filter(Boolean).join(' ')+' · 이 날짜에 확인된 회차 없음';
  const missingFilm=selection&&!matched?'<p class="missing-film">'+e(missingStart)+'</p>':'';
  const matchingFilms=new Set(program?.shows);
  const rowContext={day,next:info.next,now,match:matched,schedule:s,interactive:!staticPage,invited:selection?.shared};
  const rows=ordered.map((row,index)=>{
    const badge=matchingFilms.has(row)?(selection.shared&&row!==matched?'같은 상영작':filmLabel):'';
    return showtimeRow(row,index,rowContext,badge);
  }).join('');
  const preview=program?.shows||ordered;
  const nextIndex=preview.indexOf(program?program.next:info.next);
  const concurrent=nextIndex>=0&&preview[nextIndex+1]?.time===preview[nextIndex].time;
  const includeNext=concurrent||selection?.shared&&matched!==program.next;
  const following=nextIndex<0?[]:preview.slice(nextIndex+(includeNext?0:1),nextIndex+(includeNext?2:3));
  const teaser=following.length&&!staticPage?'<ul class="compact-program" aria-label="'+(concurrent?'동시 상영작':'이후 상영 회차')+'">'+following.map(row=>{
    const note=screeningSource(s,row);
    return '<li><time>'+e(row.time)+'</time><span class="teaser-film"><span>'+e(row.title)+'</span>'+(note?'<small class="screening-source">'+e(note)+'</small>':'')+'</span></li>';
  }).join('')+'</ul>':'';
  const report=new URL('https://github.com/kdkrkwhr/drive-in-korea/issues/new');
  report.search=new URLSearchParams({title:'[극장 정보 수정] '+t.name,body:'극장: '+t.name+' ('+t.id+')\n수정할 항목(운영 상태 / 요금 / 차량 조건 / 진입구):\n확인일 및 공식 출처:\n변경 내용:\n'});
  return `<div class="detail-scroll"><div class="venue-hero"><p class="venue-meta">${statusBadge(t,info)} <span>${e(t.region)} · ${e(t.city)}</span>${dated?'<time class="basis-date" datetime="'+e(day)+'">'+e(dateBasis(day))+'</time>':''}</p>
    <h2>${e(t.name)}</h2>${teaser}${missingFilm}${matched?'<button class="query-session" type="button" data-jump-show>'+filmLabel+' · '+e(matched.time)+' '+e(matched.title)+' '+icon('next')+'</button>':''}<p class="address"><span class="street">${e(t.address)}</span></p>
    <div class="hero-links">${t.phone?'<a class="hero-chip" href="tel:'+e(t.phone)+'">'+icon('phone')+'전화걸기</a>':''}
      ${staticPage?'':`<button class="hero-chip" type="button" data-copy="${e(t.address)}" aria-label="주소 복사">${icon('copy')}주소복사</button>
      <button class="hero-chip" type="button" data-share="${e(t.id)}">${icon('share')}공유하기</button>`}
      ${radio?'<span class="fm">'+icon('radio')+radio+'</span>':''}</div><small class="copy-status" role="status"></small>
    ${update}${info.kind==='unknown'||isStopped(t)?'<p class="meta">기본 정보 확인 '+e(t.checked)+' · '+source(t)+'</p>':''}</div>
    ${(isStopped(t)||t.operation==='unknown')&&t.statusNote?'<p class="venue-status-note">'+e(t.statusNote)+'</p>':''}
    <section class="info-box"><div class="section-title"><h3>${dated&&day===koreaDay(now)?'오늘의 상영시간표':'상영시간표'}</h3><span>${dated?e(dateLabel(day)):''}</span></div>
    ${rows?'<ol class="showtimes">'+rows+'</ol>':'<p class="unavailable">'+e(isStopped(t)?labels.operation[t.operation]:scheduleMessage(s))+(notice?' '+link(notice,'극장 공지 보기 ↗'):'')+'</p>'}
    ${s.listedShows?.length?'<ul class="posted-program">'+s.listedShows.map(r=>'<li><time>'+e(r.time)+'</time> '+e(r.title)+'</li>').join('')+'</ul>':''}
    ${dated&&rows&&!info.next?'<p class="meta">'+e(info.summary)+'</p>':''}
    ${evidence?'<p class="meta">'+evidence+'</p>':''}</section>
    ${dated?weekProgram(t,koreaDay(now),day):''}
    ${day<=koreaDay(now)?weatherCard(t,day,dated):''}
    ${admission(t)}
    ${driveThru(t,day,dated)}
    ${!isStopped(t)?visitorGuide(t):''}
    ${t.arrival&&!isStopped(t)?'<p class="arrival">'+icon('pin')+e(t.arrival.name)+(t.arrival.address?' · '+e(t.arrival.address):'')+' '+link(t.arrival.source,'진입 안내 ↗')+'</p>':''}
    <footer class="detail-foot">기본 정보 확인 ${e(t.checked)} · ${source(t)}${t.references?.length?' · '+t.references.map((url,i)=>link(url,'추가 출처 '+(i+1)+' ↗')).join(' · '):''}<br>${link(report.href,'정보 수정 제보 ↗')}${staticPage?'':' · <a href="'+e(theaterPath(t.id,day,koreaDay(now),selection?.title,selection?.time,pinnedDay))+'">극장 고유 주소 ↗</a>'}</footer></div>${actionBar(t,screeningAction)}`;
}
