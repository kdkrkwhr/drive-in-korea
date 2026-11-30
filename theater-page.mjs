import {details} from './detail-view.mjs?v=bcdc6f4bd85c';
import {koreaDay} from './model.mjs?v=bcdc6f4bd85c';
const article=document.querySelector('article[data-id]');
let venue=JSON.parse(document.querySelector('#venue-data').textContent);
let previous;
function render(){
  const day=koreaDay();
  if(day===previous)return;
  previous=day;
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

