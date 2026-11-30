import {observeMinute} from './minute-clock.mjs?v=9f81bc395520';
import {copyAddress,handlePosterError} from './detail-format.mjs?v=9f81bc395520';
import {details} from './detail-view.mjs?v=9f81bc395520';
import {koreaDay} from './model.mjs?v=9f81bc395520';
const article=document.querySelector('article[data-id]');
article.addEventListener('error',handlePosterError,true);
let venue=JSON.parse(document.querySelector('#venue-data').textContent);
let previous;
article.addEventListener('click',event=>{const button=event.target.closest('[data-copy]');if(button)copyAddress(button);});
function render(){
  const day=koreaDay();
  const minute=Math.floor(Date.now()/60000);
  if(minute===previous)return;
  previous=minute;
  article.innerHTML=details(venue,day,{staticPage:true}).replace(/<h2>(.*?)<\/h2>/,'<h1>$1</h1>');
}
observeMinute(render);
try{
  const response=await fetch(new URL('./theater-data/latest.json',import.meta.url));
  if(response.ok){
    const fresh=(await response.json()).theaters.find(t=>t.id===article.dataset.id);
    if(fresh){venue=fresh;previous=null;render();}
  }
}catch{/* The embedded, dated venue record also works offline. */}
