import {details} from './detail-view.mjs';
import {koreaDay} from './model.mjs';
const article=document.querySelector('article[data-id]');
let venue=JSON.parse(document.querySelector('#venue-data').textContent);
let previous;
function render(){
  const day=koreaDay();
  const minute=Math.floor(Date.now()/60000);
  if(minute===previous)return;
  previous=minute;
  article.innerHTML=details(venue,day,{staticPage:true}).replace(/<h2>(.*?)<\/h2>/,'<h1>$1</h1>');
}
render();
setInterval(render,15000);
document.addEventListener('visibilitychange',render);
try{
  const response=await fetch(new URL('./theater-data/latest.json',import.meta.url));
  if(response.ok){
    const fresh=(await response.json()).theaters.find(t=>t.id===article.dataset.id);
    if(fresh){venue=fresh;previous=null;render();}
  }
}catch{/* The embedded, dated venue record also works offline. */}
