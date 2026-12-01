import {koreaDay,weekDays,matches,visitInfo,currentSchedule,matchingProgram,filmSelection,sameFilm,screeningSource,escapeHtml as e} from './model.mjs?v=a3ebe8a9fc98';
import {facetCount} from './project-search.mjs?v=a3ebe8a9fc98';
import {details} from './detail-view.mjs?v=a3ebe8a9fc98';
import {icon,card,dateLabel,dateBasis,shareTheater,copyAddress,handlePosterError,updateDaySelect,setPublishedScreenings,lastCheckedLabel} from './detail-format.mjs?v=a3ebe8a9fc98';
import {observeMinute} from './minute-clock.mjs?v=a3ebe8a9fc98';
import {setupMap} from './map-engine.mjs?v=a3ebe8a9fc98';
import {comparisonRows} from './table-view.mjs?v=a3ebe8a9fc98';

const $=selector=>document.querySelector(selector);
const form=$('#filters'), panel=$('#panel'), dialog=$('#detail'), list=$('#list'), guide=$('#guide');
const comparison=$('#table-view'), tableRows=$('#compare-rows'), results=$('#compare-results');
const modeSwitch=$('.view-switch'), extraOptions=$('#filter-options'), recoveryBox=$('#recovery');
dialog.addEventListener('error',handlePosterError,true);
list.addEventListener('error',handlePosterError,true);
const keys=['q','region','suv','booking','food','tonight','remaining','date','unverified'];
const names={q:'검색어',region:'권역',suv:'SUV',booking:'발권',food:'음식 반입',tonight:'당일 상영',remaining:'남은 회차'};
const options={
  remaining:[['on','남은 회차만']],
  unverified:[['on','영업 미확인 극장 포함']],
  region:[['호남','호남만'],['제주','제주만']],
  suv:[['yes','제한 없음'],['conditional','조건부 가능'],['no','입장 불가'],['unknown','미확인']],
  booking:[['onsite','현장 발권']],food:[['conditional','조건부 반입'],['no','반입 불가']]
};
const labels={remaining:'상영시간',unverified:'운영 상태',region:'세부 권역',suv:'SUV 입장',booking:'발권',food:'외부 음식'};
$('#filter-options').innerHTML=Object.entries(options).map(([key,items])=>'<fieldset><legend>'+labels[key]+'</legend>'+items.map(([value,label])=>'<button type="button" data-filter="'+key+'" data-value="'+value+'" aria-pressed="false">'+label+'</button>').join('')+'</fieldset>').join('');
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const catalogStatus=$('#catalog-status'),dateRecovery=$('#date-recovery');
let catalogBody=null,catalogBusy=false,lastCheck=0;
let theaters=[],map,selected,saved,resumeDetail,returnFocus,lastMinute,nearby=null,values={};
const mobile=matchMedia('(max-width: 767px), (max-width: 1000px) and (max-height: 500px)');
function listScroller(){return getComputedStyle(list).overflowY==='visible'?$('#browse'):list;}
function dockSwitch(){
  if(!comparison.open)(mobile.matches?$('#panel-mode-slot'):$('#map-mode-slot')).append(modeSwitch);
}
mobile.addEventListener('change',dockSwitch);
dockSwitch();
function apply(valuesToApply) {
  values=Object.fromEntries(keys.filter(k=>valuesToApply[k]).map(k=>[k,valuesToApply[k]]));
  form.q.value=values.q||'';
}
function clearVenue(url) {
  for(const key of ['venue','film','time'])url.searchParams.delete(key);
}
function writeURL() {
  const url=new URL(location.href);
  for(const key of keys) {if(values[key])url.searchParams.set(key,values[key]);else url.searchParams.delete(key);}
  history.replaceState(history.state,'',url);
}
function setSheet(mode,previousView) {
  const previous=panel.dataset.sheet;
  const fromHandle=document.activeElement===$('#list-toggle');
  const camera=mobile.matches&&previous!==mode?(previousView??map?.captureVisibleView()):null;
  if(mode==='peek'&&selected&&['expanded','detail'].includes(previous)){
    const scroll=dialog.querySelector('.detail-scroll'),match=scroll?.querySelector('[data-matched-show]');
    const bounds=scroll?.getBoundingClientRect(),row=match?.getBoundingClientRect();
    resumeDetail={mode:previous,scroll:scroll?.scrollTop||0,matched:row&&row.top<bounds.bottom&&row.bottom>bounds.top};
  }
  panel.dataset.sheet=mode;
  const open=mode==='expanded';
  $('#list-toggle').setAttribute('aria-expanded',String(open));
  labelSheet(mode);
  if(fromHandle&&mobile.matches&&selected&&mode==='expanded')$('#minimize-detail').focus({preventScroll:true});
  document.documentElement.style.setProperty('--sheet-size',mobile.matches?panel.offsetHeight+'px':'0px');
  if(camera)map.restoreVisibleView(camera);
  if(previous==='peek'&&mode===resumeDetail?.mode){
    const scroll=dialog.querySelector('.detail-scroll');
    if(scroll){
      scroll.scrollTop=resumeDetail.scroll;
      if(resumeDetail.matched)scrollToProgram(scroll.querySelector('[data-matched-show]'));
    }
    resumeDetail=null;
  }
}
function labelSheet(mode){
  const sessions=mode==='detail'?dialog.querySelectorAll('.showtimes li').length:0;
  const label={compact:'극장 목록',peek:selected?.name,expanded:'지도 넓게 보기',detail:sessions?'전체 '+sessions+'회 보기':'상세 펼치기'}[mode];
  $('#sheet-label').textContent=label;
  $('#list-toggle').setAttribute('aria-label',mode==='compact'?'극장 목록 펼치기':mode==='peek'?label+' 상세 보기':label);
  if(mode==='compact')$('#list-toggle').setAttribute('aria-describedby','dock-remaining');
  else if(mode==='peek'||mode==='detail')$('#list-toggle').setAttribute('aria-describedby',$('#dock-source').hidden?'dock-session':'dock-session dock-source');
  else $('#list-toggle').removeAttribute('aria-describedby');
}
function more(open) {
  $('#more').setAttribute('aria-expanded',String(open));$('#filter-options').hidden=!open;
  if(open&&mobile.matches&&!comparison.open)setSheet('expanded');
}
function setComparison(open) {
  if(open===comparison.open)return;
  if(open){
    modeSwitch.hidden=true;
    $('#compare-filters').append(form,extraOptions);
    results.prepend(catalogStatus,recoveryBox);
    comparison.showModal();
  }else{
    comparison.close();modeSwitch.hidden=false;
    dockSwitch();
    $('.result-head').before(form,extraOptions);
    $('#browse').before(catalogStatus);list.before(recoveryBox);
  }
  $('#view-map').setAttribute('aria-pressed',String(!open));
  $('#view-table').setAttribute('aria-pressed',String(open));
}
function switchView(open) {
  if(open===comparison.open)return;
  if(!open&&mobile.matches)setSheet('compact');
  if(!open&&history.state?.cinemaTable){history.back();return;}
  const url=new URL(location.href);
  if(open)url.searchParams.set('view','table');else url.searchParams.delete('view');
  if(open)history.pushState({cinemaTable:true},'',url);else history.replaceState(null,'',url);
  setComparison(open);render({clockOnly:true});
  (open?$('#close-table'):mobile.matches&&panel.dataset.sheet==='compact'?$('#sheet-table'):$('#view-table')).focus({preventScroll:true});
}
function sheetGesture(expand) {
  const mode=panel.dataset.sheet;
  if(!selected)setSheet(expand?'expanded':'compact');
  else if(expand)setSheet((mode==='peek'&&resumeDetail?.mode)||'expanded');
  else setSheet(mode==='expanded'?'detail':'peek');
  if(selected)map.focusVenue(selected);
}
function collapseMapSheet() {
  if(!mobile.matches || !['expanded','detail'].includes(panel.dataset.sheet))return;
  setSheet(selected?'peek':'compact');
  $('#list-toggle').focus({preventScroll:true});
}
function updateFilter(key,value) {
  if(value)values[key]=value;else delete values[key];
  if(key==='q')form.q.value=value||'';
  if(key==='date'&&selected&&saved){
    saved.changedDay=true;
    const url=new URL(location.href);url.searchParams.delete('time');history.replaceState(history.state,'',url);
  }
  listScroller().scrollTop=0;results.scrollTop=0;writeURL();render();
}
function selectedProgram(now,day) {
  const schedule=currentSchedule(selected,day);
  const params=new URL(location.href).searchParams,film=params.get('film'),time=params.get('time');
  if(!film||film.length>120)return matchingProgram(selected,values.q,schedule,now,day);
  const program=matchingProgram(selected,film,schedule,now,day,true)||{title:film,shows:[],next:null,missing:true};
  if(params.get('date')===day&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){
    program.invitation={time,title:film,show:schedule.shows.find(row=>row.time===time&&sameFilm(row.title,film))};
  }
  return program;
}
function paintDetails(opening=false) {
  const box=$('#detail-content'),scroll=box.querySelector('.detail-scroll')?.scrollTop||0;
  const weekOpen=box.querySelector('.week-program')?.open;
  const nearbyOpen=!opening&&box.querySelector('.drive-thru')?.open;
  const active=box.contains(document.activeElement)?document.activeElement:null;
  const target=active?.getAttribute('href');
  const now=new Date(),day=values.date||koreaDay(now);
  const program=selectedProgram(now,day);
  updateDaySelect($('#detail-day'),day,koreaDay(now),date=>{
    const s=currentSchedule(selected,date);
    return s.shows.length?s.shows.length+'회 편성':s.status==='none'?'상영 없음':s.status==='unpublished'?'시간표 미공지':'시간표 미확인';
  });
  const detailKey=JSON.stringify([selected.id,day]);
  const manual=box.dataset.detailKey===detailKey?box.querySelector('.copy-status input'):null;
  const status=manual?.parentElement;
  const selection=manual===active&&manual?[manual.selectionStart,manual.selectionEnd,manual.selectionDirection]:null;
  box.dataset.detailKey=detailKey;
  box.innerHTML=details(selected,day,{now,program,pinnedDay:Boolean(values.date)});
  if(status){
    box.querySelector('.copy-status').replaceWith(status);
    if(selection){manual.focus({preventScroll:true});manual.setSelectionRange(...selection);}
  }
  if(weekOpen)box.querySelector('.week-program').open=true;
  const nearbySection=box.querySelector('.drive-thru');
  if(nearbyOpen&&nearbySection)nearbySection.open=true;
  box.querySelector('.detail-scroll').scrollTop=scroll;
  if(target){
    const same=[...box.querySelectorAll('a')].find(a=>a.getAttribute('href')===target);
    (same||(active.closest('.drive-thru')&&nearbySection?.querySelector('summary')))?.focus({preventScroll:true});
  }
  else if(active?.dataset.shareStart){
    const same=[...box.querySelectorAll('[data-share-start]')].find(button=>button.dataset.shareStart===active.dataset.shareStart&&sameFilm(button.dataset.shareFilm,active.dataset.shareFilm));
    (same||box.querySelector('[data-share]'))?.focus({preventScroll:true});
  }
  else if(active?.closest('.week-program'))box.querySelector('.week-program summary')?.focus({preventScroll:true});
  else if(active?.hasAttribute('data-map-stops'))(nearbySection?.querySelector('[data-map-stops]')||nearbySection?.querySelector('summary'))?.focus({preventScroll:true});
  else if(active?.closest('.drive-thru'))nearbySection?.querySelector('summary').focus({preventScroll:true});
  else if(active?.hasAttribute('data-share'))box.querySelector('[data-share]')?.focus({preventScroll:true});
  else if(active?.hasAttribute('data-copy'))box.querySelector('[data-copy]')?.focus({preventScroll:true});
  else if(active?.hasAttribute('data-jump-show'))box.querySelector('[data-jump-show]')?.focus({preventScroll:true});
  const info=visitInfo(selected,now,day),next=program?program.next:info.next;
  const prefix=program?'검색한 영화 ':info.future?'첫 회차 ':'다음 회차 ';
  const shared=program?.invitation?filmSelection(program,day,now):null;
  const simultaneous=program?program.shows.filter(row=>row.time===next?.time).length:info.simultaneous;
  const summary=shared?['공유한 회차 '+shared.time+' '+shared.title,shared.status].filter(Boolean).join(' · '):
    next?prefix+next.time+' '+(simultaneous>1?simultaneous+'편 동시 상영':next.title):program?program.title+(program.missing?' · 확인된 회차 없음':' · 남은 회차 없음'):info.summary;
  const dayPrefix=day===koreaDay(now)?'':Number(day.slice(5,7))+'/'+Number(day.slice(8))+' · ';
  const origin=screeningSource(currentSchedule(selected,day),shared?shared.row:next);
  panel.toggleAttribute('data-full-summary',Boolean(shared||origin));
  const checked=lastCheckedLabel(currentSchedule(selected,day),now);
  const source=$('#dock-source');source.textContent=[checked,origin].filter(Boolean).join(' · ');source.hidden=!origin;
  $('#dock-session').textContent=[dayPrefix+summary,!origin&&checked].filter(Boolean).join(' · ');
  $('#dock-session').title=[dayPrefix+summary,checked,origin].filter(Boolean).join(' · ');
  if(['detail','peek'].includes(panel.dataset.sheet))labelSheet(panel.dataset.sheet);
  dialog.setAttribute('aria-label',selected.name);
}
function show(t,push=true,pinKey=null,visit=null) {
  const mapTap=pinKey && mobile.matches;
  const switchingPin=mapTap&&dialog.open&&selected?.id!==t.id;
  const previousView=mapTap?map.captureVisibleView():null;
  const fromTable=comparison.open;
  if(fromTable)setComparison(false);
  if(!dialog.open||switchingPin){
    saved=visit?.before||{camera:map.capture(),pinKey,scroll:listScroller().scrollTop,sheet:switchingPin?'compact':panel.dataset.sheet,more:!$('#filter-options').hidden};
    returnFocus=document.activeElement;
    saved.cardId=returnFocus?.closest('.card')?.dataset.id;
    const toMap=Boolean(pinKey)||(mobile.matches&&saved.sheet==='compact');
    $('#return-label').textContent=fromTable?'비교표로':toMap?'지도로':'목록으로';
  }
  if(push){
    const now=new Date(),day=values.date||koreaDay(now);
    const film=matchingProgram(t,values.q,currentSchedule(t,day),now,day);
    const url=new URL(location.href);url.searchParams.delete('view');url.searchParams.delete('time');url.searchParams.set('venue',t.id);
    if(film)url.searchParams.set('film',filmSelection(film,day,now).title);else url.searchParams.delete('film');
    if(dialog.open)history.replaceState(switchingPin?null:history.state,'',url);else history.pushState({cinemaDetail:true},'',url);
  }
  $('#location-note').hidden=true;$('#missing-venue').hidden=true;
  resumeDetail=null;selected=t;$('#browse').hidden=true;paintDetails(true);
  if(!dialog.open)dialog.show();
  $('#detail-content .detail-scroll').scrollTop=0;
  setSheet(visit?.sheet||(mapTap?'peek':'detail'),previousView);
  if(mapTap)resumeDetail=null;
  map.focusVenue(t,{keepVisible:mapTap&&pinKey===t.id,position:visit?.position});
  $(mapTap?'#list-toggle':'.close').focus({preventScroll:true});
}
function leave() {
  if(!selected)return;
  resumeDetail=null;selected=null;dialog.close();$('#browse').hidden=false;
  if(saved){
    more(saved.more);setSheet(saved.sheet);map.restore(saved.camera,saved.pinKey);listScroller().scrollTop=saved.scroll;
  }
  if(!saved?.pinKey) {
    const card=saved?.cardId?list.querySelector('[data-id="'+CSS.escape(saved.cardId)+'"]'):null;
    if(card)card.focus({preventScroll:true});
    else if(returnFocus?.isConnected&&returnFocus!==document.body)returnFocus.focus({preventScroll:true});
    else (mobile.matches&&panel.dataset.sheet==='compact'?$('#list-toggle'):form.q).focus({preventScroll:true});
  }
  saved=null;
}
function closeDetail() {
  if(history.state?.cinemaDetail){history.back();return;}
  const url=new URL(location.href);clearVenue(url);history.replaceState(null,'',url);leave();
}
function missingVenue() {
  const url=new URL(location.href);
  clearVenue(url);
  history.replaceState(null,'',url);
  $('#missing-venue').hidden=false;
}
function readLocation() {
  const params=new URL(location.href).searchParams;
  const previousVenue=selected?.id,chosenDay=values.date;
  const keepDay=previousVenue&&saved?.changedDay&&!params.has('venue');
  const returningToMap=comparison.open&&!params.has('venue')&&params.get('view')!=='table';
  if(selected) leave();
  const venue=theaters.find(t=>t.id===params.get('venue'));
  setComparison(!venue&&params.get('view')==='table');
  if(returningToMap){
    if(mobile.matches)setSheet('compact');
    writeURL();
  }else apply(Object.fromEntries(params));
  if(keepDay){if(chosenDay)values.date=chosenDay;else delete values.date;writeURL();}
  render();
  if(dateRecovery.open)return;
  if(venue){
    const visit=history.state?.pinVisit;
    if(visit?.id===venue.id&&mobile.matches)show(venue,false,visit.before.pinKey,visit);
    else show(venue,false);
  }else if(params.has('venue'))missingVenue();
  else if(history.state?.cinemaSearch&&mobile.matches&&!comparison.open){setSheet('expanded');form.q.focus({preventScroll:true});}
  else if(comparison.open&&previousVenue)tableRows.querySelector('[data-venue="'+CSS.escape(previousVenue)+'"] [data-open-venue]')?.focus({preventScroll:true});
  else if(returningToMap)(mobile.matches&&panel.dataset.sheet==='compact'?$('#sheet-table'):$('#view-table')).focus({preventScroll:true});
}
function controls(day){
  $('#query-clear').hidden=!values.q;
  document.querySelectorAll('#filters [data-filter],#filter-options [data-filter]').forEach(button=>{
    const {filter,value}=button.dataset;
    const active=(values[filter]||'')===value || (value==='호남·제주'&&['호남','제주'].includes(values.region));
    button.setAttribute('aria-pressed',String(active));
    let badge=button.querySelector('.facet-count');
    if(!badge){badge=document.createElement('span');badge.className='facet-count';button.append(badge);}
    const matched=facetCount(theaters,values,filter,value,day);
    badge.textContent=String(matched);
    if(button.hasAttribute('aria-label')) {
      button.dataset.label??=button.getAttribute('aria-label');
      button.setAttribute('aria-label',button.dataset.label+' '+matched+'곳');
    }
  });
  const count=Object.keys(options).filter(k=>options[k].some(([v])=>v===values[k])).length;
  $('#filter-count').textContent=count?' '+count:'';
}
function recovery(visible,day){
  const box=$('#recovery');box.hidden=visible.length>0;if(box.hidden)return;
  const include=values.unverified!=='on'&&theaters.some(t=>matches(t,{...values,unverified:'on'},day));
  const priority=['q','remaining','tonight','suv','booking','food','region'].filter(k=>values[k]);
  const key=priority.find(k=>theaters.some(t=>matches(t,{...values,[k]:''},day)))||priority[0];
  const region=values.region||'전국';
  let action='전체 조건 해제';
  if(key==='q'){action='검색어 지우기';}
  else if(key==='tonight'){action=priority.every(k=>['tonight','region'].includes(k))?region+' 전체 극장 보기':'상영 조건 해제';}
  else if(key)action=names[key]+' 조건 해제';
  const suggestion=include?'<button data-filter="unverified" data-value="on">영업 미확인 극장 포함</button>':
    '<button id="clear" data-remove="'+e(key||'')+'">'+e(action)+'</button>';
  if(box.dataset.suggestion===suggestion)return;
  const focused=box.contains(document.activeElement);
  box.dataset.suggestion=suggestion;
  box.innerHTML='<p role="status">조건에 맞는 극장이 없습니다</p><div><button type="button" data-reset>필터 초기화</button>'+suggestion+'</div>';
  if(focused)box.querySelector('button').focus({preventScroll:true});
}
function dockAvailability(visible,info,day,now) {
  const today=koreaDay(now),dated=visible.filter(t=>info.get(t.id).kind==='confirmed');
  const later=dated.filter(t=>{
    const movie=matchingProgram(t,values.q,currentSchedule(t,day),now,day);
    return movie?movie.next:info.get(t.id).next;
  }).length;
  const noShows=visible.length>0&&visible.every(t=>currentSchedule(t,day).status==='none');
  const label=$('#dock-remaining'),nextDay=$('#next-viewing-day');
  const prefix=day===today?'':Number(day.slice(5,7))+'/'+Number(day.slice(8))+' · ';
  label.textContent=prefix+(later?'남은 회차 '+later+'곳':dated.length?'확인된 회차 모두 시작':noShows?'상영 없음':visible.length?'상영시간표 미확인':'검색 결과 없음');
  nextDay.hidden=!(day===today&&!later&&(dated.length||noShows||values.remaining));
  if(nextDay.hidden)return;
  const future=weekDays(today).slice(1).find(date=>theaters.some(t=>matches(t,values,date,now)&&currentSchedule(t,date).shows.length));
  nextDay.dataset.date=future||'';
  nextDay.textContent=future?(future===weekDays(today)[1]?'내일':Number(future.slice(5,7))+'/'+Number(future.slice(8)))+' 보기':'관람일 선택';
}
function distance(t){
  const rad=Math.PI/180;
  return Math.sin((t.lat-nearby.latitude)*rad/2)**2+Math.cos(nearby.latitude*rad)*Math.cos(t.lat*rad)*Math.sin((t.lon-nearby.longitude)*rad/2)**2;
}
function render({clockOnly=false}={}){
  const now=new Date(),today=koreaDay(now);lastMinute=Math.floor(now.getTime()/60000);
  if(values.date&&!weekDays(today).includes(values.date)){
    const iso=/^\d{4}-\d{2}-\d{2}$/.test(values.date);
    $('#date-recovery-title').textContent=iso?'조회 기간 밖의 관람일 · '+values.date.replace(/-/g,'.'):'관람일을 다시 선택해 주세요';
    if(!dateRecovery.open)dateRecovery.showModal();
    return;
  }
  if(dateRecovery.open)dateRecovery.close();
  const day=values.date||today,when=day===today?'오늘':dateLabel(day);
  updateDaySelect($('#browse-day'),day,today,date=>{
    if(catalogBody===null)return '';
    const count=theaters.filter(t=>currentSchedule(t,date).status==='confirmed'&&matches(t,values,date,now)).length;
    return count+'곳 확인';
  });
  $('#tonight .chip-label').textContent=day===today?'오늘 상영':'상영 예정';
  $('#tonight').title=when+' 회차가 확인된 극장';
  $('.map-legend .confirmed').textContent=day===today?'오늘 상영':'상영 예정';
  $('#compare-sort option[value="status"]').textContent=day===today?'오늘 상영 우선':'상영 예정 우선';
  if(catalogBody===null){$('#query-clear').hidden=!values.q;return;}
  const visible=theaters.filter(t=>matches(t,values,day,now));
  const info=new Map(theaters.map(t=>[t.id,visitInfo(t,now,day)]));
  const confirmed=[...info.values()].filter(v=>v.kind==='confirmed').length;
  $('#browse-date').dateTime=day;$('#browse-date').textContent=dateBasis(day);
  $('#catalog-summary').textContent='등록 '+theaters.length+'곳 · '+when+' 상영 확인 '+confirmed+'곳';
  const order={confirmed:0,open:1,unknown:2,stopped:3};
  visible.sort(nearby?(a,b)=>distance(a)-distance(b):(a,b)=>order[info.get(a.id).kind]-order[info.get(b.id).kind]);
  const scroll=listScroller().scrollTop,activeCard=document.activeElement?.closest('#list .card');
  const cardIndex=activeCard?[...list.children].indexOf(activeCard):-1;
  let needsRecoveryFocus=false;
  list.innerHTML=visible.map(t=>card(t,info.get(t.id),values.date,values.q?matchingProgram(t,values.q,currentSchedule(t,day),now,day):null,now)).join('');listScroller().scrollTop=scroll;
  if(activeCard){
    const target=list.querySelector('[data-id="'+CSS.escape(activeCard.dataset.id)+'"]')||list.children[Math.min(cardIndex,list.children.length-1)];
    if(target)target.focus({preventScroll:true});else needsRecoveryFocus=true;
  }
  $('#count').textContent=visible.length+'곳';$('#dock-count').textContent=visible.length+'곳';
  $('#result-scope').textContent=values.q?'검색 결과':values.region?values.region+' 극장':Object.keys(values).some(key=>key!=='date')?'조건에 맞는 극장':'전국 극장';
  dockAvailability(visible,info,day,now);
  const excluded=$('#excluded');
  const hiddenCount=values.unverified==='on'?0:facetCount(theaters,values,'unverified','on',day)-visible.length;
  excluded.hidden=hiddenCount<=0;
  if(hiddenCount>0){
    excluded.textContent='미확인 '+hiddenCount+'곳 제외';
    excluded.setAttribute('aria-label','영업 미확인 극장 '+hiddenCount+'곳 제외 · 포함 필터 열기');
  }
  if(comparison.open){
    const disclosureKey=el=>el.closest('tr').dataset.venue+'/'+el.className;
    const openDetails=new Set([...tableRows.querySelectorAll('details[open]')].map(disclosureKey));
    const focused=document.activeElement?.closest('#compare-rows a,#compare-rows summary');
    const rowId=focused?.closest('tr').dataset.venue,href=focused?.getAttribute('href');
    const disclosureClass=focused?.closest('details')?.className;
    const rowIndex=focused?.closest('tr')?.sectionRowIndex;
    tableRows.innerHTML=comparisonRows(visible,info,day,$('#compare-sort').value,location.search,now);
    for(const disclosure of tableRows.querySelectorAll('details')){
      disclosure.open=openDetails.has(disclosureKey(disclosure));
    }
    results.querySelector('table').hidden=!visible.length;
    $('.compare-credit').hidden=!visible.some(t=>t.weather?.date===day&&t.weather.provider==='MET Norway'&&t.weather.hours?.length);
    $('#compare-count').textContent='검색 결과 '+visible.length+'곳';
    $('#compare-date').textContent=day.slice(0,4)+'년 '+dateLabel(day)+' 기준';
    if(rowId){
      const row=tableRows.querySelector('[data-venue="'+CSS.escape(rowId)+'"]');
      const same=disclosureClass?row?.querySelector('details.'+CSS.escape(disclosureClass)+' summary'):[...row?.querySelectorAll('a')||[]].find(a=>a.getAttribute('href')===href);
      const target=same||tableRows.rows[Math.min(rowIndex,tableRows.rows.length-1)]?.querySelector('[data-open-venue]');
      if(target)target.focus({preventScroll:true});else needsRecoveryFocus=true;
    }
  }
  controls(day);recovery(visible,day);map?.update(visible,Object.keys(values).some(key=>key!=='date'),day,clockOnly,selected);
  if(needsRecoveryFocus)(recoveryBox.querySelector('button')||form.q).focus({preventScroll:true});
  if(selected)paintDetails();
}
$('#near').onclick=()=>{
  const note=$('#location-note'),message=note.querySelector('[role=status]'),choose=$('#choose-region');
  note.hidden=false;choose.hidden=true;
  const fail=()=>{message.textContent='현재 위치를 확인할 수 없어요.';choose.hidden=false;};
  if(!navigator.geolocation){fail();return;}
  message.textContent='현재 위치 확인 중…';
  navigator.geolocation.getCurrentPosition(({coords})=>{
    nearby=coords;render();const first=theaters.filter(t=>matches(t,values,values.date||koreaDay())).sort((a,b)=>distance(a)-distance(b))[0];
    if(first){map.around(coords,first);message.textContent='가까운 극장 순 · 직선거리 기준';}
    else message.textContent='이 조건에 맞는 극장이 없습니다.';
  },fail,{timeout:8000,maximumAge:60000});
};
$('#close-location').onclick=()=>{
  $('#location-note').hidden=true;
  $(mobile.matches&&panel.dataset.sheet==='expanded'?'#list-toggle':'#near').focus({preventScroll:true});
};
$('#choose-region').onclick=()=>{
  $('#location-note').hidden=true;focusSearch();
  (form.querySelector('.region-row [aria-pressed=true]')||form.querySelector('.region-row button')).focus();
};
$('#fit').addEventListener('click',()=>{
  if(mobile.matches&&!selected){more(false);setSheet('compact');}
},{capture:true});
form.q.addEventListener('input',()=>updateFilter('q',form.q.value));
for(const select of [$('#browse-day'),$('#detail-day')]){
  let initialDay=null,initialTime=null,pinned=false,changed=false;
  const remember=()=>{
    initialDay=select.value;initialTime=new URL(location.href).searchParams.get('time');
    pinned=Boolean(values.date);changed=false;
  };
  const commit=()=>updateFilter('date',select.value===koreaDay()?'':select.value);
  const cancel=event=>{
    if(event.key!=='Escape'||!initialDay)return;
    event.preventDefault();event.stopPropagation();
    if(changed&&select.value!==initialDay){
      updateFilter('date',pinned||initialDay!==koreaDay()?initialDay:'');
      if(initialTime){
        const url=new URL(location.href);url.searchParams.set('time',initialTime);
        history.replaceState(history.state,'',url);render({clockOnly:true});
      }
    }
    initialDay=null;changed=false;
  };
  select.addEventListener('pointerdown',remember);
  select.addEventListener('keydown',event=>{
    if(event.key==='Escape'){cancel(event);return;}
    if((event.altKey&&event.key==='ArrowDown')||[' ','Enter','F4'].includes(event.key)){
      if(!initialDay||!changed)remember();
    }
  });
  select.addEventListener('keyup',event=>{
    // Some native popups consume keydown and emit change immediately before Escape's keyup.
    if(event.key==='Escape')cancel(event);
    else if(event.key==='Enter'&&changed){initialDay=null;changed=false;}
  });
  select.addEventListener('blur',()=>{initialDay=null;changed=false;});
  select.onchange=()=>{changed=true;commit();};
}
function focusResult(){
  if(mobile.matches&&!comparison.open)setSheet('expanded');
  const first=comparison.open?tableRows.querySelector('[data-open-venue]'):list.querySelector('.card');
  const target=first||(!catalogStatus.hidden?$('#retry-catalog'):recoveryBox.querySelector('button'));
  if(target)target.focus();
}
form.addEventListener('submit',event=>{event.preventDefault();focusResult();});
form.q.addEventListener('keydown',event=>{
  if(event.key==='ArrowDown'&&!event.isComposing&&!event.altKey&&!event.ctrlKey&&!event.metaKey){
    event.preventDefault();focusResult();
  }
});
$('#query-clear').onclick=()=>{updateFilter('q','');form.q.focus();};
$('#more').onclick=()=>more($('#filter-options').hidden);
$('#excluded').onclick=()=>{more(true);extraOptions.querySelector('[data-filter="unverified"]').focus();};
function scrollToProgram(element){
  if(!element)return;
  const scroll=element.closest('.detail-scroll');
  scroll.scrollTop+=element.getBoundingClientRect().top-scroll.getBoundingClientRect().top-8;
}
function handleControls(event){
  if(event.target.closest('[data-map-stops]')){
    if(mobile.matches)setSheet('peek');
    map.focusStops();return;
  }
  if(event.target.closest('[data-jump-show]')){scrollToProgram(dialog.querySelector('[data-matched-show]'));return;}
  const button=event.target.closest('[data-filter]');
  if(button){const {filter,value}=button.dataset;updateFilter(filter,values[filter]===value?'':value);return;}
  const clear=event.target.closest('[data-remove]');
  if(clear){updateFilter(clear.dataset.remove,'');return;}
  if(event.target.closest('[data-reset]')){apply(values.date?{date:values.date}:{});writeURL();render();form.q.focus({preventScroll:true});return;}
  const share=event.target.closest('[data-share],[data-share-start]');
  if(share){
    const now=new Date(),day=values.date||koreaDay(now),schedule=currentSchedule(selected,day);
    let program=selectedProgram(now,day);
    if(share.dataset.shareStart){
      const {shareStart:time,shareFilm:title}=share.dataset;
      program=matchingProgram(selected,title,schedule,now,day,true);
      if(!program)return;
      program.invitation={time,title,show:program.shows.find(row=>row.time===time)};
    }
    const film=filmSelection(program,day,now);
    if(film)film.source=screeningSource(schedule,film.row);
    shareTheater(share,selected.name,day,film,Boolean(values.date));return;
  }
  const copy=event.target.closest('[data-copy]');if(copy)copyAddress(copy);
}
panel.addEventListener('click',handleControls);
comparison.addEventListener('click',handleControls);
$('#view-table').onclick=$('#sheet-table').onclick=()=>switchView(true);
function clearSelectionHere(){
  if(selected){
    const camera=map.capture(),url=new URL(location.href);clearVenue(url);
    history.replaceState(null,'',url);leave();
    map.restore({...camera,reframe:null},null);
  }
}
function dismissPin(){
  if(saved?.pinKey){
    saved.sheet='compact';closeDetail();return;
  }
  clearSelectionHere();setSheet('compact');$('#list-toggle').focus({preventScroll:true});
}
$('#dismiss-peek').onclick=dismissPin;
function focusSearch(event){
  event?.preventDefault();
  if(selected&&mobile.matches&&saved?.pinKey){
    const url=new URL(location.href);clearVenue(url);
    const portable=({reframe,...coordinates})=>coordinates;
    const position=portable(map.capture()),before={...saved,camera:portable(saved.camera)};
    const pinVisit={id:selected.id,sheet:panel.dataset.sheet,position,before};
    history.replaceState({...history.state,pinVisit},'');
    history.pushState({cinemaSearch:true},'',url);
    leave();map.restore(position);
  }else clearSelectionHere();
  if(mobile.matches&&!comparison.open)setSheet('expanded');
  form.q.focus({preventScroll:true});
}
$('#sheet-search').onclick=$('.skip').onclick=focusSearch;
$('#next-viewing-day').onclick=event=>{
  const date=event.currentTarget.dataset.date;
  if(date){updateFilter('date',date);$('#list-toggle').focus({preventScroll:true});}
  else{setSheet('expanded');$('#browse-day').focus({preventScroll:true});}
};
$('#find-another').onclick=()=>{$('#missing-venue').hidden=true;focusSearch();};
$('#dismiss-missing').onclick=()=>{
  $('#missing-venue').hidden=true;
  (mobile.matches?$('#list-toggle'):form.q).focus({preventScroll:true});
};
$('#minimize-detail').onclick=()=>{
  if(!suppressClick){setSheet('peek');map.focusVenue(selected);$('#list-toggle').focus({preventScroll:true});}
  suppressClick=false;
};
$('#view-map').onclick=()=>comparison.open?switchView(false):collapseMapSheet();
$('#close-table').onclick=()=>switchView(false);
$('#compare-sort').onchange=()=>{results.scrollTop=0;render({clockOnly:true});};
comparison.addEventListener('cancel',event=>{event.preventDefault();switchView(false);});
tableRows.addEventListener('click',event=>{
  const link=event.target.closest('[data-open-venue]');
  if(!link||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();show(theaters.find(t=>t.id===link.closest('tr').dataset.venue));
});
list.addEventListener('click',event=>{
  const a=event.target.closest('[data-id]');
  if(a&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();show(theaters.find(t=>t.id===a.dataset.id));}
});
const handle=$('#list-toggle');
let dragStart=null,suppressClick=false;
for(const grip of [handle,$('#minimize-detail')]){
  grip.addEventListener('pointerdown',event=>{dragStart=event.clientY;suppressClick=false;grip.setPointerCapture(event.pointerId);});
  grip.addEventListener('pointerup',event=>{
    if(dragStart===null)return;
    const delta=event.clientY-dragStart;
    if(Math.abs(delta)>24){sheetGesture(delta<0);suppressClick=true;}
    dragStart=null;
  });
  grip.addEventListener('pointercancel',()=>{dragStart=null;});
}
handle.onclick=()=>{
  if(!suppressClick){
    if(selected&&panel.dataset.sheet==='expanded'){setSheet('peek');map.focusVenue(selected);}
    else{
      const program=selected&&panel.dataset.sheet==='detail'?(dialog.querySelector('[data-matched-show]')||dialog.querySelector('.showtimes .upcoming')||dialog.querySelector('.showtimes')?.closest('section')):null;
      sheetGesture(panel.dataset.sheet!=='expanded');
      scrollToProgram(program);
    }
  }
  suppressClick=false;
};
let swipe=null;
panel.addEventListener('touchstart',event=>{
  const control=event.target.closest('button,a,input,select,textarea,summary,[contenteditable=true]');
  if(!mobile.matches||event.touches.length!==1||(control&&!control.matches('#list .card'))){swipe=null;return;}
  const browseScroll=event.target.closest('#browse')?listScroller():null;
  const scroll=event.target.closest('.detail-scroll,#filter-options')||browseScroll;
  if(scroll?.scrollTop>0 || browseScroll?.scrollTop>0){swipe=null;return;}
  const p=event.touches[0];swipe={x:p.clientX,y:p.clientY,scroll};
},{passive:true});
panel.addEventListener('touchend',event=>{
  if(!swipe)return;const p=event.changedTouches[0],dy=p.clientY-swipe.y;
  if(Math.abs(dy)>60&&Math.abs(dy)>Math.abs(p.clientX-swipe.x)*1.5 && !(swipe.scroll?.scrollTop>0))sheetGesture(dy<0);
  swipe=null;
},{passive:true});
panel.addEventListener('touchcancel',()=>{swipe=null;},{passive:true});
$('.close').onclick=closeDetail;
$('#guide-open').onclick=()=>guide.showModal();$('#guide-close').onclick=()=>guide.close();
guide.addEventListener('click',event=>{if(event.target===guide)guide.close();});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.isComposing||event.defaultPrevented||guide.open||comparison.open||dateRecovery.open)return;
  if(map?.dismissStop(true)){event.preventDefault();return;}
  if(!$('#cluster-panel').hidden)map.closeGroup(true);else if(dialog.open)closeDetail();else if(!$('#filter-options').hidden){event.preventDefault();more(false);$('#more').focus();}
  else if(mobile.matches&&panel.dataset.sheet==='expanded'){event.preventDefault();collapseMapSheet();}
});
new ResizeObserver(()=>document.documentElement.style.setProperty('--sheet-size',mobile.matches?panel.offsetHeight+'px':'0px')).observe(panel);
window.addEventListener('popstate',()=>{if(map&&catalogBody!==null)readLocation();});
async function refreshCatalog(){
  if(!map||catalogBusy)return;
  if(lastCheck)map.recoverResources();
  catalogBusy=true;lastCheck=Date.now();
  const retry=$('#retry-catalog'),wasRetry=document.activeElement===retry;
  retry.disabled=true;
  if(catalogBody===null)$('#dock-remaining').textContent='불러오는 중…';
  try{
    const response=await fetch('./theater-data/latest.json',{cache:'no-cache',signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('catalog '+response.status);
    const body=await response.text();
    if(body!==catalogBody){
      const data=JSON.parse(body);
      if(!Array.isArray(data.theaters))throw Error('invalid catalog');
      const first=catalogBody===null;
      catalogBody=body;theaters=data.theaters;
      setPublishedScreenings(data.sharePages);
      $('#view-table').disabled=$('#sheet-table').disabled=false;
      if(first)readLocation();
      else{
        if(selected){
          const updated=theaters.find(t=>t.id===selected.id);
          if(updated){
            const moved=updated.lat!==selected.lat||updated.lon!==selected.lon;
            selected=updated;if(moved)map.focusVenue(updated);
          }
          else{
            leave();missingVenue();
          }
        }
        render({clockOnly:true});
      }
    }
    catalogStatus.hidden=true;
    if(wasRetry)(comparison.open?$('#close-table'):selected?$('.close'):mobile.matches&&panel.dataset.sheet==='compact'?$('#list-toggle'):form.q).focus({preventScroll:true});
  }catch{
    const first=catalogBody===null;
    catalogStatus.querySelector('[role=status]').textContent=first?'극장 목록을 불러오지 못했어요.':'최신 자료를 불러오지 못해 이전 시간표를 표시합니다.';
    catalogStatus.hidden=false;
    if(first){list.replaceChildren();$('#dock-count').textContent='';$('#dock-remaining').textContent='목록 연결 실패';}
  }finally{retry.disabled=false;catalogBusy=false;}
}
function resolveViewingDay(mapOnly){
  const url=new URL(location.href);url.searchParams.delete('date');url.searchParams.delete('time');
  if(mapOnly){url.searchParams.delete('view');clearVenue(url);}
  history.replaceState(history.state,'',url);
  dateRecovery.close();readLocation();
}
$('#date-today').onclick=()=>resolveViewingDay(false);
$('#date-map').onclick=()=>resolveViewingDay(true);
dateRecovery.addEventListener('cancel',event=>{event.preventDefault();resolveViewingDay(true);});
$('#retry-catalog').onclick=refreshCatalog;
apply(Object.fromEntries(new URL(location.href).searchParams));
function focusAfterLastPin(){
  const compact=mobile.matches&&panel.dataset.sheet==='compact';
  const target=compact?($('#next-viewing-day').hidden?$('#sheet-search'):$('#next-viewing-day')):recoveryBox.querySelector('button')||form.q;
  target.focus({preventScroll:true});
}
setupMap(show,mobile,collapseMapSheet,focusAfterLastPin).then(engine=>{map=engine;refreshCatalog();});
observeMinute(()=>{
  if(catalogBody!==null && Math.floor(Date.now()/60000)!==lastMinute)render({clockOnly:true});
  if(!document.hidden && map && Date.now()-lastCheck>=5*60000)refreshCatalog();
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden && Date.now()-lastCheck>=30000)refreshCatalog();});
window.addEventListener('online',refreshCatalog);
window.addEventListener('pageshow',event=>{if(event.persisted)refreshCatalog();});
