import {observeMinute} from './minute-clock.mjs?v=f2c5da6db725';
import {copyAddress,handlePosterError,updateDaySelect} from './detail-format.mjs?v=f2c5da6db725';
import {details} from './detail-view.mjs?v=f2c5da6db725';
import {koreaDay,weekDays} from './model.mjs?v=f2c5da6db725';
const article=document.querySelector('article[data-id]');
article.addEventListener('error',handlePosterError,true);
let venue=JSON.parse(document.querySelector('#venue-data').textContent);
let previous;
const select=document.querySelector('#venue-day');
select.parentElement.hidden=false;
select.onchange=()=>{
  const url=new URL(location.href);
  if(select.value===koreaDay())url.searchParams.delete('date');else url.searchParams.set('date',select.value);
  history.replaceState(null,'',url);
  previous=null;render();
};
article.addEventListener('click',event=>{const button=event.target.closest('[data-copy]');if(button)copyAddress(button);});
function render(){
  const today=koreaDay(),url=new URL(location.href),requested=url.searchParams.get('date');
  const day=weekDays(today).includes(requested)?requested:today;
  const minute=Math.floor(Date.now()/60000);
  if(minute===previous)return;
  previous=minute;
  updateDaySelect(select,day,today);
  if(requested&&day===today){url.searchParams.delete('date');history.replaceState(null,'',url);}
  document.querySelector('a.back').href='../../'+(day!==today?'?date='+day:'')+'#explore';
  const open=article.querySelector('.week-program')?.open;
  const weekFocused=document.activeElement?.matches('.week-program summary');
  article.innerHTML=details(venue,day,{staticPage:true}).replace(/<h2>(.*?)<\/h2>/,'<h1>$1</h1>');
  if(open)article.querySelector('.week-program').open=true;
  if(weekFocused)article.querySelector('.week-program summary')?.focus({preventScroll:true});
}
observeMinute(render);
try{
  const response=await fetch(new URL('./theater-data/latest.json',import.meta.url));
  if(response.ok){
    const fresh=(await response.json()).theaters.find(t=>t.id===article.dataset.id);
    if(fresh){venue=fresh;previous=null;render();}
  }
}catch{/* The embedded, dated venue record also works offline. */}
