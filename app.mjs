import {koreaDay,currentSchedule,matches,labels,escapeHtml as e} from './model.mjs';
import {details,dateLabel} from './detail-view.mjs';
import {setupMap} from './map-engine.mjs';
const $ = sel => document.querySelector(sel);
const form=$('#filters'), dialog=$('#detail');
let theaters=[], map, selected, day=koreaDay();
const url=new URL(location.href);
function filters() {return Object.fromEntries(new FormData(form));}
function render(){
  day=koreaDay();$('#day').textContent=dateLabel(day)+' 기준';
  const visible=theaters.filter(t=>matches(t,filters(),day));
  $('#count').textContent=visible.length+'곳';
  $('#list').innerHTML=visible.length?visible.map(t=>{
    const sch=currentSchedule(t,day), first=sch.shows[0],active=sch.status==='confirmed';
    const info=first?first.time+' '+first.title:['paused','closed'].includes(t.operation)?labels.operation[t.operation]:labels.schedule[sch.status];
    return `<a class="card" href="./theaters/${e(t.id)}/" data-id="${e(t.id)}"><span class="card-place">${e(t.city)}</span><h3>${e(t.name)}</h3><span class="badge ${active?'on':''}">${active?'● ':''}${e(info)}</span><span class="arrow" aria-hidden="true">↗</span></a>`;
  }).join(''):'<div class="empty"><b>조건에 맞는 극장이 없습니다.</b><button type="button" id="clear">필터 초기화</button></div>';
  map?.update(visible,visible.length!==theaters.length);if(selected)$('#detail-content').innerHTML=details(selected,day);
}
function sync(){const u=new URL(location.href);for(const k of ['q','region','suv','booking','food','tonight']){const v=filters()[k];if(v)u.searchParams.set(k,v);else u.searchParams.delete(k);}history.replaceState(null,'',u);render();}
function open(t){selected=t;$('#detail-content').innerHTML=details(t,day);dialog.setAttribute('aria-label',t.name);if(!dialog.open)dialog.showModal();dialog.scrollTop=0;}
async function start(){
  const r=await fetch('./theater-data/latest.json');if(!r.ok)throw Error(r.status);
  theaters=(await r.json()).theaters;
  for(const reg of [...new Set(theaters.map(t=>t.region))].sort()) form.region.add(new Option(reg,reg));
  for(const key of ['q','region','suv','booking','food'])form.elements[key].value=url.searchParams.get(key)||'';
  $('#tonight').checked=url.searchParams.has('tonight');
  render();map=await setupMap(open);render();
}
form.addEventListener('input',sync);form.addEventListener('submit',ev=>ev.preventDefault());
$('#tonight').addEventListener('input',sync);
$('#list').addEventListener('click',ev=>{const a=ev.target.closest('[data-id]');if(a&&!ev.ctrlKey&&!ev.metaKey&&!ev.shiftKey){ev.preventDefault();open(theaters.find(t=>t.id===a.dataset.id));}
  if(ev.target.id==='clear'){form.reset();sync();form.q.focus();}});
$('.close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{selected=null;});
dialog.addEventListener('click',ev=>{if(ev.target===dialog){const b=dialog.getBoundingClientRect();if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)dialog.close();}});
const tick=()=>{if(koreaDay()!==day)render();};setInterval(tick,15000);document.addEventListener('visibilitychange',tick);
start().catch(err=>{console.error(err);$('#list').innerHTML='<p class="empty">목록을 불러오지 못했습니다. <button type="button" onclick="location.reload()">다시 시도</button></p>';});

