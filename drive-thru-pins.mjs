import {describeStop,nearbyStops,stopRoute} from './drive-thru.mjs?v=a793aacab57c';

// Prefer an icon immediately above its coordinate. Separate neighboring targets
// when necessary and retain a stem to the original point for every placement.
function markerCenter(x,y,width,height,obstacles,previous,zooming) {
  const fits=(cx,cy)=>cx>=23 && cy>=23 && cx<=width-23 && cy<=height-23 &&
    !obstacles.some(b=>cx+23>b.left && cx-23<b.right && cy+23>b.top && cy-23<b.bottom);
  if(previous){
    const cx=x+parseFloat(previous.style.left),cy=y+parseFloat(previous.style.top);
    if(zooming || fits(cx,cy))return [cx,cy];
  }
  for (const radius of [26,50,78,105]) {
    for (const [dx,dy] of [[0,-1],[0,1],[1,0],[-1,0],[.71,-.71],[-.71,-.71],[.71,.71],[-.71,.71]]) {
      const cx=x+dx*radius, cy=y+dy*radius;
      if (fits(cx,cy)) return [cx,cy];
    }
  }
}

// Place the road under the markers, including when a bend is in view but its store is offscreen.
function drawRoutes(svg,stops,venue,project,selectedKey) {
  const groups=new Map(Array.from(svg.children,g=>[g.dataset.stop,g]));
  for (const stop of stops) {
    const points=stopRoute(stop);
    if (!points.length) continue;
    const projected=points.map(project);
    if (!projected.every(p=>p && p.every(Number.isFinite))) continue;
    const xy=p=>p[0].toFixed(1)+' '+p[1].toFixed(1);
    const line='M'+projected.map(xy).join('L');
    let g=groups.get(stop.key);
    if (!g) {
      g=document.createElementNS(svg.namespaceURI,'g');
      g.dataset.stop=stop.key;
      for (const cls of ['road-access','road-casing','road-line']) {
        const path=document.createElementNS(svg.namespaceURI,'path');
        path.setAttribute('class',cls);g.append(path);
      }
      svg.append(g);
    }
    groups.delete(stop.key);
    const [access,casing,road]=g.children;
    access.setAttribute('d','M'+xy(project(stop))+'L'+xy(projected[0])+'M'+xy(projected.at(-1))+'L'+xy(project(venue)));
    casing.setAttribute('d',line);road.setAttribute('d',line);
    g.toggleAttribute('data-active',stop.key===selectedKey);
  }
  for (const unused of groups.values()) unused.remove();
  const active=svg.querySelector('[data-active]');
  if (active && active!==svg.lastElementChild) svg.append(active);
}

export function createDriveThruPins(redraw) {
  const layer=document.querySelector('#drive-thru-pins'), card=document.querySelector('#stop-card');
  const roads=document.querySelector('#drive-thru-routes'),credit=document.querySelector('#route-credit');
  const close=card.querySelector('.stop-close');
  let current=null;
  function dismiss(returnFocus=false) {
    if (!current) return false;
    const trigger=layer.querySelector('[aria-expanded="true"]');
    trigger?.setAttribute('aria-expanded','false');
    card.hidden=true;current=null;redraw();
    if (returnFocus) (trigger || document.querySelector('.pin.chosen') || document.querySelector('#list-toggle')).focus({preventScroll:true});
    return true;
  }
  close.onclick=()=>dismiss(true);
  function showCard(stop,day,venue) {
    const info=describeStop(stop,day,venue.driveThru.checkedOn);
    card.querySelector('.dt-art').className='dt-art '+info.art;
    card.querySelector('strong').textContent=info.name;
    card.querySelector('.stop-route').textContent='극장까지 '+info.route+(stopRoute(stop).length?'':' · 도로 경로 미확인');
    card.querySelector('.stop-hours').textContent=info.hours;
    card.querySelector('a').href=info.url;
    card.hidden=false;
  }
  function draw(venue,day,project,covered,zooming) {
    const stops=nearbyStops(venue,day);
    layer.hidden=!stops.length;
    if (stops.length || roads.childElementCount) drawRoutes(roads,stops,venue,project,current?.venue===venue?.id?current?.key:null);
    credit.hidden=!roads.childElementCount;
    if (!stops.length && !layer.childElementCount && !current) return;
    const {width,height}=layer.getBoundingClientRect();
    const obstacles=[...covered,...Array.from(document.querySelectorAll('#pins .pin'),b=>b.getBoundingClientRect())];
    const unused=new Map(Array.from(layer.children,node=>[node.dataset.stop,node]));
    let activeVisible=false;
    for (const stop of stops) {
      if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lon)) continue;
      const point=project(stop);
      if (!point) continue;
      const [x,y]=point;
      if (x<0 || y<0 || x>width || y>height || covered.some(b=>x>b.left && x<b.right && y>b.top && y<b.bottom)) continue;
      let node=unused.get(stop.key);
      const center=markerCenter(x,y,width,height,obstacles,node?.lastElementChild,zooming);
      if (!center) continue;
      const [cx,cy]=center;
      obstacles.push({left:cx-22,top:cy-22,right:cx+22,bottom:cy+22});
      const info=describeStop(stop,day,venue.driveThru.checkedOn);
      if (!node) {
        node=document.createElement('div');
        node.className='dt-anchor '+info.art;
        node.dataset.stop=stop.key;
        node.innerHTML='<i class="dt-stem"></i><button class="dt-pin" type="button" aria-controls="stop-card"><span class="dt-art '+info.art+'" aria-hidden="true"></span></button>';
        layer.append(node);
      }
      unused.delete(stop.key);
      node.style.left=x+'px';node.style.top=y+'px';
      const stem=node.firstElementChild, button=node.lastElementChild;
      stem.style.width=Math.hypot(cx-x,cy-y)+'px';
      stem.style.transform='rotate('+Math.atan2(cy-y,cx-x)+'rad)';
      button.style.left=(cx-x)+'px';button.style.top=(cy-y)+'px';
      button.title=info.name+' · '+info.route;
      button.setAttribute('aria-label',info.name+' 드라이브 스루 매장 정보');
      const active=current?.venue===venue.id && current?.key===stop.key;
      button.setAttribute('aria-expanded',String(active));
      if (active) {activeVisible=true;showCard(stop,day,venue);}
      button.onclick=()=>{
        if (current?.venue===venue.id && current?.key===stop.key) {dismiss(true);return;}
        dismiss();current={venue:venue.id,key:stop.key};
        button.setAttribute('aria-expanded','true');
        showCard(stop,day,venue);close.focus({preventScroll:true});redraw();
      };
    }
    const lostFocus=[...unused.values()].some(node=>node.contains(document.activeElement));
    for (const node of unused.values()) node.remove();
    if (!activeVisible && current && !zooming) dismiss(card.contains(document.activeElement));
    if (lostFocus) (layer.querySelector('button') || document.querySelector('.pin.chosen') || document.querySelector('#list-toggle')).focus({preventScroll:true});
  }
  return {draw,dismiss};
}
