import {details} from './detail-view.mjs';
import {koreaDay} from './model.mjs';
const article=document.querySelector('article[data-id]');
const response=await fetch(new URL('./theater-data/latest.json',import.meta.url));
if(response.ok){const t=(await response.json()).theaters.find(t=>t.id===article.dataset.id);
  if(t){let previous;const render=()=>{const day=koreaDay();if(day!==previous){previous=day;article.innerHTML=details(t,day,{staticPage:true}).replace(/<h2>(.*?)<\/h2>/,'<h1>$1</h1>');}};render();setInterval(render,15000);document.addEventListener('visibilitychange',render);}
}
