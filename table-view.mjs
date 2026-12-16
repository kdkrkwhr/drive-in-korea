import {activeWeather,currentSchedule,escapeHtml as e,labels,koreaDay,scheduleMessage,matchingProgram,remainingShows,screeningSource,filmSelection} from './model.mjs?v=137edd22d14f';
import {icon,statusBadge,venueLinks,noticeUrl,scheduleUpdate,pendingProgram} from './detail-format.mjs?v=137edd22d14f';

const rank={confirmed:0,open:1,unknown:2,stopped:3};
const korean=new Intl.Collator('ko',{numeric:true});

function showList(rows,schedule) {
  return '<ol class="compare-program">'+[...rows].sort((a,b)=>a.time.localeCompare(b.time)).map(row=>{
    const source=screeningSource(schedule,row);
    return '<li><time>'+e(row.time)+'</time><span>'+e(row.title)+(source?'<small class="compare-source">'+e(source)+'</small>':'')+'</span></li>';
  }).join('')+'</ol>';
}
function program(schedule,info,film,day,params,now) {
  const dated=schedule.shows.length>0;
  const posted=schedule.reason==='undatedProgram'?schedule.listedShows:[];
  const rows=dated?schedule.shows:posted;
  const note=dated?'':'<span class="compare-muted">'+e(info.kind==='stopped'?info.status:scheduleMessage(schedule))+'</span>';
  if(!rows?.length)return note;
  if(!dated)return note+showList(rows);
  const matching=film?film.shows:rows;
  const primary=params.get('remaining')==='on'?remainingShows(matching,now,day):matching;
  const full=primary.length===rows.length?'':'<details class="all-shows"><summary>전체 '+rows.length+'회 보기</summary>'+showList(rows,schedule)+'</details>';
  return (primary.length?showList(primary,schedule):'<span class="compare-muted">남은 회차 없음</span>')+full;
}

function forecast(t,day) {
  const hours=activeWeather(t,day);
  const temps=hours.map(h=>h.temp).filter(Number.isFinite);
  if(!temps.length)return '<span class="compare-muted">'+(day>koreaDay()?'당일 제공':'예보 미확인')+'</span>';
  const min=Math.min(...temps),max=Math.max(...temps);
  const temperature=(min===max?min:min+'–'+max)+'°C';
  const probability=hours.map(h=>h.pop).filter(Number.isFinite);
  const rain=hours.map(h=>h.precip).filter(Number.isFinite);
  let precipitation='강수 정보 미확인';
  if(probability.length)precipitation='강수확률 최대 '+Math.max(...probability)+'%';
  else if(rain.length)precipitation='시간당 최대 '+Math.max(...rain)+'㎜';
  return '<b>'+e(temperature)+'</b><small>'+e(precipitation)+'</small>';
}

function entryValues(t) {
  return [['car',labels.suv[t.suv]],['ticket',labels.booking[t.booking]],['cup',labels.food[t.food]]]
    .map(([symbol,label])=>'<span>'+icon(symbol)+e(label)+'</span>').join('');
}

function priceText(price) {
  if(!price)return '<span class="compare-muted">요금 문의</span>';
  const [base,...notes]=price.split(/ · |\.\s+/);
  return '<b>'+e(base)+'</b>'+(notes.length?'<details class="price-notes"><summary>요금 상세</summary>'+e(notes.join(' · '))+'</details>':'');
}

export function comparisonRows(visible,info,day,sort,search='',now=new Date()) {
  const sorted=[...visible].sort((a,b)=>{
    const group=sort==='region'?korean.compare(a.region,b.region):sort==='name'?0:rank[info.get(a.id).kind]-rank[info.get(b.id).kind];
    return group||korean.compare(a.name,b.name);
  });
  const params=new URLSearchParams(search);
  for(const key of ['view','venue','time','film'])params.delete(key);
  return sorted.map(t=>{
    const state=info.get(t.id),{map,url,label}=venueLinks(t);
    const location=t.city.startsWith(t.region+' ')?t.city:t.region+' · '+t.city;
    const schedule=currentSchedule(t,day),film=matchingProgram(t,params.get('q'),schedule,now,day);
    const starts=film?film.shows:schedule.shows;
    const shown=params.get('remaining')==='on'?remainingShows(starts,now,day):starts;
    const verify=label==='예매하기'&&schedule.operator?.status==='confirmed'&&shown.length>0&&shown.every(row=>screeningSource(schedule,row));
    const action=verify?'회차 확인':label;
    const notice=state.kind!=='stopped'&&!schedule.shows.length&&noticeUrl(t,schedule);
    const update=scheduleUpdate(t,schedule,now);
    const destination=new URLSearchParams(params);
    destination.set('venue',t.id);
    if(film)destination.set('film',filmSelection(film,day,now).title);
    return '<tr role="row" data-venue="'+e(t.id)+'">'+
      '<th role="rowheader" scope="row" class="compare-venue"><a data-open-venue href="?'+e(destination.toString())+'">'+e(t.name)+'</a><small>'+e(location)+'</small></th>'+
      '<td role="cell" class="compare-state">'+statusBadge(t,state)+'</td>'+
      '<td role="cell" class="compare-shows"><span class="mobile-label">상영시간표</span>'+program(schedule,state,film,day,params,now)+pendingProgram(schedule)+update+(notice?' <a class="notice-link" href="'+e(notice)+'" target="_blank" rel="noreferrer">극장 공지 보기 ↗</a>':'')+'</td>'+
      '<td role="cell" class="compare-price"><span class="mobile-label">관람 요금</span>'+priceText(t.price)+'</td>'+
      '<td role="cell" class="compare-entry"><span class="mobile-label">입장 조건</span><div>'+entryValues(t)+'</div></td>'+
      '<td role="cell" class="compare-weather"><span class="mobile-label">저녁 날씨 <span class="compare-period">19–24시</span></span>'+forecast(t,day)+'</td>'+
      '<td role="cell" class="compare-actions"><a href="'+e(map)+'" target="_blank" rel="noreferrer">'+(t.arrival?'네이버지도 주차장':'네이버지도')+icon('external')+'</a>'+
      (url?'<a class="'+(label==='예매하기'?'book':'')+'" href="'+e(url)+'"'+(url.startsWith('tel:')?'':' target="_blank" rel="noreferrer"')+'>'+e(action)+'</a>':'')+'</td></tr>';
  }).join('');
}
