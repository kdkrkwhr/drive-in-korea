import { koreaDay, matches, visitInfo, escapeHtml as e } from './model.mjs?v=762c63056e76';
import { details, dateLabel } from './detail-view.mjs?v=762c63056e76';
import { observeMinute } from './minute-clock.mjs?v=762c63056e76';
import { setupMap } from './map-engine.mjs?v=762c63056e76';

const $ = selector => document.querySelector(selector);
const form = $('#filters'), dialog = $('#detail'), list = $('#list'), guide = $('#guide');
const filterNames = ['q','region','suv','booking','food','tonight','stopped'];
const filterLabels = {q:'검색어',region:'권역',suv:'SUV',booking:'발권',food:'반입',tonight:'오늘 상영 확인',stopped:'휴업·폐업 포함'};
let theaters=[], map, selected, saved, queuedFilters, returnFocus, lastMinute;
let nearby = null;
function filters() { return Object.fromEntries([...new FormData(form)].filter(([,value])=>value!=='')); }
function applyFilters(values) {
  for (const k of filterNames) {
    const el=form.elements[k];
    if(el.type==='checkbox') el.checked=!!values[k];
    else el.value=values[k]||'';
  }
}
function updateUrl(values) {
  const url=new URL(location.href);
  for(const k of filterNames) { if(values[k]) url.searchParams.set(k,values[k]); else url.searchParams.delete(k); }
  history.replaceState(history.state,'',url);
}
function setExpanded(open) {
  $('.directory').classList.toggle('expanded',open);
  $('#list-toggle').setAttribute('aria-expanded',String(open));
  $('#list-toggle').textContent=open?'목록 접기':'목록 열기';
}
function paintDetails() {
  const container=$('#detail-content');
  const href=container.contains(document.activeElement) ? document.activeElement.getAttribute('href') : null;
  container.innerHTML=details(selected);
  if(href) [...container.querySelectorAll('a')].find(a=>a.getAttribute('href')===href)?.focus({preventScroll:true});
  dialog.setAttribute('aria-label',selected.name);
}
function show(t, push=true, pinKey=null) {
  if(!dialog.open) {
    saved={camera:map.capture(),pinKey,scroll:list.scrollTop,expanded:$('.directory').classList.contains('expanded')};
    returnFocus=document.activeElement;
  }
  if(push) {
    const u=new URL(location.href); u.searchParams.set('venue',t.id);
    if(dialog.open) history.replaceState(history.state,'',u);
    else history.pushState({cinemaDetail:true},'',u);
  }
  selected=t; paintDetails();
  if(!dialog.open) dialog.show();
  dialog.scrollTop=0; map.focusVenue(t);
  $('.close').focus({preventScroll:true});
}
function leave() {
  if(!selected)return;
  selected=null; dialog.close();
  if(saved){
    setExpanded(saved.expanded);
    map.restore(saved.camera,saved.pinKey);
    list.scrollTop=saved.scroll;
  }
  const mapWillFocus=saved?.pinKey;
  saved=null;
  if(mapWillFocus)return;
  if(returnFocus!==document.body && returnFocus?.isConnected && returnFocus.getClientRects().length) returnFocus.focus({preventScroll:true});
  else if(getComputedStyle($('#list-toggle')).display!=='none') $('#list-toggle').focus({preventScroll:true});
  else form.q.focus({preventScroll:true});
}
function closeDetail() {
  if(history.state?.cinemaDetail) {history.back();return;}
  const u=new URL(location.href);u.searchParams.delete('venue');history.replaceState(null,'',u);leave();
  if(queuedFilters){applyFilters(queuedFilters);updateUrl(queuedFilters);queuedFilters=null;render();}
}
function readLocation() {
  const params=new URL(location.href).searchParams;
  if(selected)leave();
  const values=queuedFilters||Object.fromEntries(params);
  applyFilters(values);
  if(queuedFilters) {updateUrl(values);queuedFilters=null;}
  render();
  const t=theaters.find(item=>item.id===params.get('venue'));
  if(t)show(t,false);
}
function sync() {
  const values=filters();
  if(selected){queuedFilters=values;closeDetail();return;}
  updateUrl(values);render();
}
function removeCondition(k) {
  const el=form.elements[k]; if(!el)return;
  if(el.type==='checkbox') el.checked=false; else el.value='';
  sync();
}
function card(t,now) {
  const info=visitInfo(t,now);
  return `<a class="card" href="./theaters/${e(t.id)}/" data-id="${e(t.id)}"><span class="card-place">${e(t.city)}</span><h3>${e(t.name)}</h3><span class="state ${info.kind}">${e(info.status)}</span><span class="card-session">${e(info.summary)}</span>${t.suvNote?`<small class="car-note">${e(t.suvNote)}</small>`:''}</a>`;
}
function chips(values) {
  $('#chips').innerHTML=Object.entries(values).filter(([k])=>k!=='q').map(([k,v])=>{
    const label=form.elements[k].selectedOptions?.[0]?.textContent||filterLabels[k]||v;
    return `<button data-remove="${e(k)}" aria-label="${e(label)} 해제">${e(label)} ×</button>`;
  }).join('');
}
function recovery(values,visible) {
  const panel=$('#recovery');panel.hidden=visible.length>0;
  if(panel.hidden)return;
  const region=values.region||'전국';
  const compatible=k=>theaters.some(t=>matches(t,{...values,[k]:''}));
  const priority=['q','tonight','suv','booking','food','region','stopped'].filter(k=>values[k]);
  const key=priority.find(compatible)||priority[0];
  let message='현재 조건에 맞는 극장이 없습니다.',action='전체 조건 해제';
  if(key==='q'){message='검색어에 맞는 극장이 없습니다.';action='검색어 지우기';}
  else if(key==='tonight'){
    message=region+'에서 오늘 회차가 확인된 극장이 없습니다.';
    action=Object.keys(values).every(k=>['tonight','region'].includes(k))?region+' 전체 극장 보기':'오늘 상영 조건 해제';
  }else if(key){action=filterLabels[key]+' 조건 해제';}
  panel.querySelector('p').textContent=message;
  panel.querySelector('div').innerHTML=`<button id="clear" ${key?'data-remove="'+e(key)+'"':'data-reset'}>${e(action)}</button>`+(priority.length>1?'<button data-reset>모두 해제</button>':'');
}
function render({clockOnly=false}={}) {
  const now=new Date(); lastMinute=Math.floor(now.getTime()/60000);
  const values=filters(),day=koreaDay(now);
  $('#day').textContent=dateLabel(day);
  const visible=theaters.filter(t=>matches(t,values,day));
  if(nearby)visible.sort((a,b)=>distance(a)-distance(b));
  const scroll=list.scrollTop;
  const focused=list.contains(document.activeElement)?document.activeElement.closest('[data-id]')?.dataset.id:null;
  list.innerHTML=visible.map(t=>card(t,now)).join('');list.scrollTop=scroll;
  if(focused)list.querySelector('[data-id="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
  $('#count').textContent=visible.length+'곳';
  $('#filter-count').textContent=Object.keys(values).filter(k=>!['q','tonight'].includes(k)).length||'';
  chips(values); recovery(values,visible);
  map?.update(visible,Object.keys(values).some(k=>k!=='stopped'),day,clockOnly);
  if(selected)paintDetails();
}
function distance(t) {
  const radians=Math.PI/180;
  const dlat=(t.lat-nearby.latitude)*radians,dlon=(t.lon-nearby.longitude)*radians;
  return Math.sin(dlat/2)**2+Math.cos(nearby.latitude*radians)*Math.cos(t.lat*radians)*Math.sin(dlon/2)**2;
}
$('#near').onclick=()=>{
  const note=$('#location-note');note.hidden=false;
  const failure=()=>{note.textContent='위치를 확인할 수 없어요. 상세 필터에서 권역을 선택하세요.';};
  if(!navigator.geolocation){failure();return;}
  note.textContent='현재 위치 확인 중…';
  navigator.geolocation.getCurrentPosition(({coords})=>{
    nearby={latitude:coords.latitude,longitude:coords.longitude};render();
    const match=theaters.filter(t=>matches(t,filters())).sort((a,b)=>distance(a)-distance(b))[0];
    if(match){map.around(coords,match);note.textContent='현재 위치에서 가까운 순 · 직선거리 기준';}
    else note.textContent='이 조건에 맞는 극장이 없습니다.';
  },failure,{timeout:8000,maximumAge:60000});
};
$('#list-toggle').onclick=()=>setExpanded(!$('.directory').classList.contains('expanded'));
form.addEventListener('input',sync);
form.addEventListener('submit',event=>{event.preventDefault();if(getComputedStyle($('#list-toggle')).display!=='none')setExpanded(true);});
document.addEventListener('click',event=>{
  const remove=event.target.closest('[data-remove]');
  if(remove){removeCondition(remove.dataset.remove);form.q.focus({preventScroll:true});}
  if(event.target.closest('[data-reset]')){form.reset();sync();form.q.focus({preventScroll:true});}
});
list.addEventListener('click',event=>{
  const a=event.target.closest('[data-id]');
  if(a&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();show(theaters.find(t=>t.id===a.dataset.id));}
});
$('.close').onclick=closeDetail;
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  if(guide.open){guide.open=false;guide.querySelector('summary').focus();}
  else if(!$('#cluster-panel').hidden)map.closeGroup(true);
  else if(dialog.open)closeDetail();
});
document.addEventListener('pointerdown',event=>{if(!guide.contains(event.target))guide.open=false;});
window.addEventListener('popstate',()=>{if(map&&theaters.length)readLocation();});
async function start() {
  map=await setupMap(show);
  const response=await fetch('./theater-data/latest.json');
  if(!response.ok)throw Error(response.status);
  theaters=(await response.json()).theaters;
  for(const reg of [...new Set(theaters.map(t=>t.region))].sort())form.region.add(new Option(reg,reg));
  readLocation();
}
const tick=()=>{if(theaters.length&&Math.floor(Date.now()/60000)!==lastMinute)render({clockOnly:true});};
observeMinute(tick);
start().catch(error=>{console.error(error);setExpanded(true);list.innerHTML='<p class="empty">목록을 불러오지 못했습니다. <a href="">다시 시도</a></p>';});
