import {koreaDay, visitInfo} from './model.mjs?v=a793aacab57c';
import {naverKey} from './runtime-config.mjs?v=a793aacab57c';
import {nearbyStops,stopRoute} from './drive-thru.mjs?v=a793aacab57c';
import {createDriveThruPins} from './drive-thru-pins.mjs?v=a793aacab57c';
const cities = [['서울',126.978,37.566],['강릉',128.90,37.75],['대전',127.38,36.35],['대구',128.60,35.87],['광주',126.85,35.16],['부산',129.08,35.18],['제주',126.53,33.5]];
const seoul = {lon:126.978,lat:37.5665};
export async function setupMap(select,sheetLayout,onMapTap,onEmptyFocus){
  const el=document.querySelector('#atlasmap'), canvas=el.querySelector('canvas'), pins=document.querySelector('#pins');
  const surface=document.querySelector('#map-frame')||el.parentElement;
  let coast=[],atlas=null,atlasRequested=false,venues=[],zoom=1,lon=seoul.lon,lat=seoul.lat,native=null,drag=null,selectionKey=null,filtered=false;
  let coastPending=false, preparingTiles=false, recoverSdk=()=>{}, syncProvider=()=>{};
  let reframe=focusResults;
  function useView(frameView){stopAtlasZoom();reframe=frameView;sheet.toggleAttribute('data-country',frameView===fit);frameView();}
  const ctx=canvas.getContext('2d');
  const popup=document.querySelector('#cluster-panel');
  const stopsLayer=createDriveThruPins(drawSoon);
  let selectedVenue=null, frame=0, day=koreaDay();
  let nativeWidth=0,nativeHeight=0,regionalMoved=false;
  let zoomBase=null,nativeZooming=false;
  let atlasZoomFrame=0,atlasZoomTarget=zoom;
  function stopAtlasZoom(){
    cancelAnimationFrame(atlasZoomFrame);atlasZoomFrame=0;
  }
  let groupKey=null, focusKey=null;
  const closeGroup=(returnToPin=false)=>{
    popup.hidden=true;popup.replaceChildren();
    if(returnToPin && groupKey){focusKey=groupKey;drawSoon();}
    groupKey=null;
  };
  function drawSoon(){if(!frame)frame=requestAnimationFrame(()=>{
    frame=0;paint();
    if(!native)syncProvider();else if(nativeZooming)drawSoon();
  });}
  const sheet=document.querySelector('#panel');
  const layer=document.querySelector('#layer');
  function viewport(){
    const w=pins.clientWidth,h=pins.clientHeight,mobile=sheetLayout.matches;
    const insets=mobile?getComputedStyle(sheet):null;
    const safeLeft=parseFloat(insets?.getPropertyValue('--safe-left'))||0;
    const safeRight=parseFloat(insets?.getPropertyValue('--safe-right'))||0;
    const left=mobile?16+safeLeft:sheet.getBoundingClientRect().right+20;
    const small=mobile && w<=370 && h<=650;
    const expanded=mobile && sheet.dataset.sheet==='expanded';
    const right=(expanded?16:small?105:mobile?61:72)+safeRight,top=expanded?12:mobile?(h<=460?80:56):38;
    const bottom=mobile?Math.min(sheet.offsetHeight+(expanded?8:22),h-top-40):36;
    return {left,right,top,bottom,w:Math.max(40,w-left-right),h:Math.max(40,h-top-bottom)};
  }
  function nativePadding() {
    const {left,right,top,bottom}=viewport();
    return {left,right,top,bottom:Math.max(0,bottom-(pins.clientHeight-surface.clientHeight))};
  }
  function focusPoint(view) {
    if(selectedVenue && !sheetLayout.matches){
      const map=pins.getBoundingClientRect(),right=sheet.getBoundingClientRect().right-map.left;
      return [(right+map.width)/2,map.height/2];
    }
    return [view.left+view.w/2,view.top+view.h/2];
  }
  function geometry(){
    const w=el.clientWidth,h=el.clientHeight,view=viewport();
    const scale=Math.min(view.w/3.85,view.h/5.8)*zoom;
    const [cx,cy]=focusPoint(view);
    return {w,h,scale,point:(x,y)=>[cx+(x-lon)*scale*.82,cy-(y-lat)*scale]};
  }
  function paint(){
    if(native){drawPins();return;}
    const {w,h,point,scale}=geometry();if(!w||!h)return;
    const density = window.devicePixelRatio || 1;
    if(canvas.width!==Math.round(w*density))canvas.width=Math.round(w*density);
    if(canvas.height!==Math.round(h*density))canvas.height=Math.round(h*density);
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    ctx.fillStyle='#d8e6e7';ctx.fillRect(0,0,w,h);
    ctx.lineWidth=1;ctx.strokeStyle='#c6d9dc';
    for(let x=117;x<141;x++){let [px]=point(x,lat);ctx.beginPath();ctx.moveTo(px,0);ctx.lineTo(px,h);ctx.stroke();}
    for(let y=26;y<47;y++){let [,py]=point(lon,y);ctx.beginPath();ctx.moveTo(0,py);ctx.lineTo(w,py);ctx.stroke();}
    ctx.fillStyle='#f5f1e3';ctx.strokeStyle='#a8b9ab';
    for(const ring of coast){ctx.beginPath();ring.forEach(([x,y],i)=>{const p=point(x,y);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);});ctx.closePath();ctx.fill();ctx.stroke();}
    if(atlas){
      const stroke=(lines,color,weight)=>{
        ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=weight;
        for(const line of lines){
          line.forEach(([x,y],i)=>{const p=point(x,y);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);});
        }
        ctx.stroke();
      };
      stroke(atlas.boundaries,'#c5c6b2',.8);
      if(scale>160)stroke(atlas.roads,'#ded7c3',1);
      stroke(atlas.majorRoads,scale>160?'#d4b98c':'#d9cdb5',scale>160?1.6:.8);
      stroke(atlas.rivers,'#a3cbd5',scale>160?2.4:1.3);
    }
    ctx.font='600 12px system-ui';ctx.lineWidth=3;ctx.strokeStyle='#f5f1e3';
    const placed=[];
    for(const [name,x,y] of atlas?.places||cities){
      const [px,py]=point(x,y);
      if(px<0||py<0||px>w||py>h||placed.some(p=>Math.abs(px-p[0])<58&&Math.abs(py-p[1])<20))continue;
      placed.push([px,py]);ctx.fillStyle='#78867b';ctx.beginPath();ctx.arc(px,py,2,0,2*Math.PI);ctx.fill();
      ctx.strokeText(name,px+5,py+4);ctx.fillStyle='#455b50';ctx.fillText(name,px+5,py+4);
    }
    ctx.fillStyle='#628187';ctx.font='italic 14px Georgia';for(const [name,x,y] of [['황해',124.8,36.4],['동해',130.4,37.25],['남해',128.15,34.05]])ctx.fillText(name,...point(x,y));
    drawPins();
  }
  function visibleZoomTiles(){
    const host=surface.getBoundingClientRect(),tiles=[];
    for(const image of surface.querySelectorAll('img')){
      if(!image.complete||image.naturalWidth<128||image.naturalHeight<128)continue;
      const rect=image.getBoundingClientRect();
      if(rect.right<=host.left||rect.left>=host.right||rect.bottom<=host.top||rect.top>=host.bottom)continue;
      if(!rect.width||!rect.height||Math.abs(rect.width-image.offsetWidth)>=1)continue;
      const distance=Math.hypot(rect.left+rect.width/2-host.left-host.width/2,rect.top+rect.height/2-host.top-host.height/2);
      tiles.push({image,src:image.currentSrc,rect,distance});
    }
    return tiles.sort((a,b)=>a.distance-b.distance);
  }
  function screenProjection(){
    if(!native){
      const {point}=geometry();
      return t=>point(t.lon,t.lat);
    }
    const projection=native.getProjection?.();
    if(!projection?.fromCoordToOffset)return ()=>null;
    const center=projection.fromCoordToOffset(native.getCenter());
    const offsetX=surface.clientWidth/2-center.x,offsetY=surface.clientHeight/2-center.y;
    const project=t=>{
      const p=projection.fromCoordToOffset(new window.naver.maps.LatLng(t.lat,t.lon));
      return [offsetX+p.x,offsetY+p.y];
    };
    // The SDK reports the destination zoom before the visible tiles finish moving.
    // Keep the last settled positions and several tiles: the SDK recycles edge
    // tiles while a wheel or pinch gesture is still changing the visible scale.
    if(!nativeZooming){
      const points=new WeakMap();
      zoomBase={tiles:visibleZoomTiles(),points};
      return t=>{
        if(!points.has(t))points.set(t,project(t));
        return points.get(t);
      };
    }
    for(const tile of zoomBase?.tiles||[]){
      if(!tile.image.isConnected||tile.image.currentSrc!==tile.src)continue;
      const box=tile.image.getBoundingClientRect();
      if(!box.width||!box.height)continue;
      const sx=box.width/tile.rect.width,sy=box.height/tile.rect.height;
      return t=>{
        const pixel=zoomBase.points.get(t);
        return pixel?[box.left+(pixel[0]-tile.rect.left)*sx,box.top+(pixel[1]-tile.rect.top)*sy]:project(t);
      };
    }
    return project;
  }
  function clusterMenu(items,key,focusMember=items[0].id){
    stopsLayer.dismiss();
    closeGroup();groupKey=key;popup.hidden=false;
    const header=document.createElement('div');header.className='cluster-heading';
    const caption=document.createElement('strong');caption.textContent='이 위치의 극장 '+items.length+'곳';
    const close=document.createElement('button');close.type='button';close.textContent='닫기';close.onclick=()=>closeGroup(true);
    header.append(caption,close);popup.append(header);
    for(const t of items){
      const btn=document.createElement('button');btn.type='button';btn.className='cluster-venue';
      btn.dataset.member=t.id;
      btn.textContent=t.name+' · '+visitInfo(t,new Date(),day).status;
      btn.onclick=()=>{const venue=venues.find(item=>item.id===t.id);closeGroup();if(venue)select(venue,true,key);};popup.append(btn);
    }
    if(focusMember!==false)(focusMember===null?close:popup.querySelector('[data-member="'+CSS.escape(focusMember)+'"]')||popup.querySelector('.cluster-venue')).focus({preventScroll:true});
  }
  function syncGroup(groups){
    if(!groupKey)return;
    const buttons=[...popup.querySelectorAll('[data-member]')],members=new Set(buttons.map(button=>button.dataset.member));
    const focused=popup.contains(document.activeElement),member=document.activeElement?.dataset.member;
    const group=groups.find(g=>g.items.some(t=>t.id===member))||groups.find(g=>g.items.some(t=>members.has(t.id)));
    const nextKey=group?.items.map(t=>t.id).join('-');
    if(nextKey===groupKey){
      group.items.forEach((t,index)=>{
        const label=t.name+' · '+visitInfo(t,new Date(),day).status;
        if(buttons[index].textContent!==label)buttons[index].textContent=label;
      });
    }else if(group?.items.length>1){
      clusterMenu(group.items,nextKey,focused?(member||null):false);
    }else{
      closeGroup();
      if(focused){
        const pin=nextKey?pins.querySelector('[data-key="'+CSS.escape(nextKey)+'"]'):pins.querySelector('.pin');
        if(pin)pin.focus({preventScroll:true});else onEmptyFocus?.();
      }
    }
  }
  function arrangeFoldedPins(covered,width,height){
    const occupied=[...covered];
    const buttons=[...pins.children].sort((a,b)=>Number(b.classList.contains('chosen'))-Number(a.classList.contains('chosen')));
    for(const button of buttons){
      const {width:w,height:h}=button.getBoundingClientRect();
      const x=parseFloat(button.style.left),y=parseFloat(button.style.top);
      const side=button.classList.contains('edge-left')?'left':button.classList.contains('edge-right')?'right':'center';
      const down=button.classList.contains('edge-top');
      let best;
      const widths=button.classList.contains('chosen')||button.classList.contains('group')?[w]:[w,44];
      for(const span of widths)for(const below of [down,!down])for(const align of new Set([side,'center','left','right'])){
        const left=x-(align==='left'?0:align==='right'?span:span/2),top=y-(below?0:h);
        const box={left,top,right:left+span,bottom:top+h};
        const inside=Math.max(0,Math.min(width,box.right)-Math.max(0,left))*Math.max(0,Math.min(height,box.bottom)-Math.max(0,top));
        let penalty=span*h-inside+(span!==w?12:0);
        for(const obstacle of occupied)penalty+=Math.max(0,Math.min(box.right+3,obstacle.right)-Math.max(left-3,obstacle.left))*Math.max(0,Math.min(box.bottom+3,obstacle.bottom)-Math.max(top-3,obstacle.top));
        if(!best||penalty<best.penalty)best={box,align,below,penalty,compact:span!==w};
      }
      button.classList.toggle('pin-dot',best.compact);
      button.classList.toggle('edge-left',best.align==='left');
      button.classList.toggle('edge-right',best.align==='right');
      button.classList.toggle('edge-top',best.below);
      occupied.push(best.box);
    }
  }
  function drawPins(){
    const project=screenProjection();
    const groups=[], width=pins.clientWidth,height=pins.clientHeight;
    const covered=[sheet,...document.querySelectorAll('.map-tools,.map-legend')]
      .filter(el=>getComputedStyle(el).visibility!=='hidden').map(el=>el.getBoundingClientRect());
    const labelBelow=(x,y,halfWidth)=>y<44||covered.some(box=>
      y>=box.bottom && y-44<box.bottom && x+halfWidth>box.left && x-halfWidth<box.right);
    function labelPlacement(x,y,group=false){
      const half=group?24:68;
      const near=covered.filter(box=>y>=box.top && y-40<=box.bottom);
      const left=x<half || near.some(box=>x>=box.right && x-half<box.right);
      const right=x>width-half || near.some(box=>x<=box.left && x+half>box.left);
      const side=right?'edge-right':left?'edge-left':'';
      const below=labelBelow(x,y,half);
      return {side,below,centerX:x+(right?-half:left?half:0),centerY:y+(below?22:-22)};
    }
    const items=selectedVenue && !venues.some(t=>t.id===selectedVenue.id)?[...venues,selectedVenue]:venues;
    for(const t of items){
      const p=project(t);if(!p)continue;
      const [x,y]=p;
      if(x<0||x>width||y<0||y>height)continue;
      if(covered.some(box=>x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom))continue;
      // On a folded phone the edge labels extend inward and may wrap to two lines.
      const narrow=width<=360;
      const label=labelPlacement(x,y);
      const near=t.id===selectedVenue?.id?null:groups.find(g=>!g.selected &&
        Math.abs(g.label.centerX-label.centerX)<(narrow?140:g.items.length>1?72:109) && Math.abs(g.label.centerY-label.centerY)<(narrow?49:37));
      if(near){
        near.items.push(t);
        if(near.items.length===2)near.label=labelPlacement(near.x,near.y,true);
      }else groups.push({x,y,label,items:[t],selected:t.id===selectedVenue?.id});
    }
    const active=pins.contains(document.activeElement)?document.activeElement.dataset.key:null;
    const unused=new Map(Array.from(pins.children,btn=>[btn.dataset.key,btn]));
    let index=0;
    for(const {x,y,items,selected,label} of groups){
      const first=items[0],group=items.length>1;
      const info=visitInfo(first,new Date(),day);
      const key=items.map(t=>t.id).join('-');
      const btn=unused.get(key)||document.createElement('button');
      unused.delete(key);
      btn.type='button';btn.className='pin '+(group?'group':info.kind)+(selected?' chosen':'');
      if(label.side)btn.classList.add(label.side);
      if(label.below)btn.classList.add('edge-top');
      btn.dataset.key=key;btn.style.left=x+'px';btn.style.top=y+'px';
      btn.title=group?'인접 극장 '+items.length+'곳':first.name+' · '+info.status;
      btn.setAttribute('aria-label',btn.title);
      if(group){
        const confirmed=items.filter(t=>visitInfo(t,new Date(),day).kind==='confirmed').length;
        if(!btn.firstElementChild){
          const bubble=document.createElement('span');bubble.className='group-bubble';bubble.textContent=items.length;btn.append(bubble);
        }
        if(confirmed){btn.classList.add('has-shows');btn.title+=' · '+(day===koreaDay()?'오늘 상영 확인':'상영 예정')+' '+confirmed+'곳';btn.setAttribute('aria-label',btn.title);}
        btn.onclick=()=>clusterMenu(items,btn.dataset.key);
      }
      else{
        if(!btn.firstElementChild)btn.innerHTML='<span class="pin-name"><span class="pin-mark" aria-hidden="true"></span><b></b></span>';
        const mark=btn.firstElementChild.firstElementChild,name=btn.firstElementChild.lastElementChild;
        const symbol={confirmed:'●',open:'◆',unknown:'◇',stopped:'Ⅱ'}[info.kind];
        if(mark.textContent!==symbol)mark.textContent=symbol;
        if(name.textContent!==first.name)name.textContent=first.name;
        btn.onclick=()=>select(first,true,btn.dataset.key);
      }
      if(btn!==pins.children[index])pins.insertBefore(btn,pins.children[index]||null);
      index++;
    }
    for(const obsolete of unused.values())obsolete.remove();
    if(sheetLayout.matches&&selectedVenue&&sheet.dataset.sheet==='peek'&&height<=430)arrangeFoldedPins(covered,width,height);
    stopsLayer.draw(selectedVenue,day,project,covered,nativeZooming || Boolean(atlasZoomFrame) || contacts.size===2);
    syncGroup(groups);
    const targetKey=focusKey||active;
    if(targetKey){
      const target=pins.querySelector('[data-key="'+CSS.escape(targetKey)+'"]');
      if(target){target.focus({preventScroll:true});focusKey=null;}
      else if(active){
        focusKey=null;
        const neighbor=pins.querySelector('.pin');
        if(neighbor)neighbor.focus({preventScroll:true});else onEmptyFocus?.();
      }
    }
  }
  function frameBounds(west,south,east,north,maxZoom=16,marginX=30,marginY=48){
    const n=window.naver.maps,projection=native.getProjection?.();
    const sw=new n.LatLng(south,west),ne=new n.LatLng(north,east);
    const view=viewport();
    if(!projection?.fromOffsetToCoord || !native.getCenter()){
      native.fitBounds(new n.LatLngBounds(sw,ne),nativePadding());
      return;
    }
    const a=projection.fromCoordToOffset(sw),b=projection.fromCoordToOffset(ne);
    const center=projection.fromOffsetToCoord(new n.Point((a.x+b.x)/2,(a.y+b.y)/2));
    // Fit the visible rectangle between floating controls and leave room above pin anchors.
    const ratio=Math.min(Math.max(30,view.w-marginX)/Math.max(1,Math.abs(b.x-a.x)),Math.max(35,view.h-marginY)/Math.max(1,Math.abs(b.y-a.y)));
    const scale=Math.max(native.getMinZoom(),Math.min(maxZoom,native.getZoom()+Math.floor(Math.log2(ratio))));
    centerOn(center.lng(),center.lat(),scale,true);
  }
  function fit(){
    lon=127.6;lat=36;zoom=1;
    if(native){
      frameBounds(125.98,33.20,129.62,38.27,9);
    }else paint();
  }
  function homeLevel(){
    const view=viewport();
    return view.w<260 || view.h<310 ? 9 : 10;
  }
  const pixelsAtLevel=(level,latitude)=>256*2**level/(360*Math.cos(latitude*Math.PI/180));
  function centerGeography(x,y,pixelsPerDegree){
    if(native){
      const level=Math.round(Math.log2(pixelsPerDegree/pixelsAtLevel(0,y)));
      centerOn(x,y,Math.max(native.getMinZoom?.()||5,Math.min(native.getMaxZoom?.()||20,level)),true);
    }else{
      const area=viewport();
      regionalMoved=true;centerOn(x,y,pixelsPerDegree/Math.min(area.w/3.85,area.h/5.8));
    }
  }
  function focusSeoul(){
    const level=homeLevel();
    if(native){centerOn(seoul.lon,seoul.lat,level,true);return;}
    const view=viewport(),base=Math.min(view.w/3.85,view.h/5.8);
    const pixelsPerDegree=pixelsAtLevel(level,seoul.lat);
    centerOn(seoul.lon,seoul.lat,pixelsPerDegree/base);
  }
  function focusResults(){
    if(!filtered||!venues.length){focusSeoul();return;}
    const xs=venues.map(t=>t.lon),ys=venues.map(t=>t.lat);
    const west=Math.min(...xs),east=Math.max(...xs),south=Math.min(...ys),north=Math.max(...ys);
    lon=(west+east)/2;lat=(south+north)/2;
    if(native){
      if(west===east && north===south){centerOn(lon,lat,12,true);}
      else frameBounds(west,south,east,north);
    }else{
      const {w,h}=viewport(),base=Math.min(w/3.85,h/5.8);
      zoom=Math.max(1,Math.min(16,Math.max(32,w-40)/(base*.82*Math.max(.001,east-west)),Math.max(32,h-40)/(base*Math.max(.001,north-south))));
    }
  }
  document.querySelector('#fit').onclick=()=>{closeGroup();useView(fit);};
  function scaleBy(dir){
    const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(native){
      native.zoomBy(dir,visibleNativeCenter()||native.getCenter(),animate);return;
    }
    regionalMoved=true;
    const from=zoom,requested=(atlasZoomFrame?atlasZoomTarget:zoom)*1.65**dir;
    atlasZoomTarget=Math.min(Math.max(512,zoom),Math.max(1,requested));
    stopAtlasZoom();
    if(!animate || atlasZoomTarget===from){zoom=atlasZoomTarget;drawSoon();return;}
    const start=performance.now();
    const step=now=>{
      const progress=Math.max(0,Math.min(1,(now-start)/180));
      zoom=from*(atlasZoomTarget/from)**(1-(1-progress)**3);
      atlasZoomFrame=progress<1?requestAnimationFrame(step):0;
      paint();if(!atlasZoomFrame)syncProvider();
    };
    atlasZoomFrame=requestAnimationFrame(step);
  }
  document.querySelector('#plus').onclick=()=>scaleBy(1);document.querySelector('#minus').onclick=()=>scaleBy(-1);
  function tapMap(){
    if(stopsLayer.dismiss(true))return;
    closeGroup();
    onMapTap?.();
  }
  // Keep the geographic point between the fingers still as their distance changes.
  const contacts=new Map();
  function contactGeometry(){
    const [a,b=a]=contacts.values(),rect=el.getBoundingClientRect();
    return {x:(a.x+b.x)/2-rect.left,y:(a.y+b.y)/2-rect.top,span:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function startGesture(moved){
    const p=contactGeometry(),{scale,point}=geometry(),[cx,cy]=point(lon,lat);
    drag={...p,zoom,moved,anchorLon:lon+(p.x-cx)/(scale*.82),anchorLat:lat-(p.y-cy)/scale};
  }
  el.onpointerdown=event=>{
    if(event.button!==0||contacts.size>=2)return;
    stopAtlasZoom();
    contacts.set(event.pointerId,{x:event.clientX,y:event.clientY});
    el.setPointerCapture(event.pointerId);
    startGesture(contacts.size>1);
  };
  el.onpointermove=event=>{
    if(!contacts.has(event.pointerId))return;
    contacts.set(event.pointerId,{x:event.clientX,y:event.clientY});
    const p=contactGeometry();
    if(!drag.moved&&Math.hypot(p.x-drag.x,p.y-drag.y)<=8)return;
    drag.moved=true;regionalMoved=true;
    if(drag.span>0)zoom=Math.max(1,Math.min(512,drag.zoom*p.span/drag.span));
    const {scale,point}=geometry(),[cx,cy]=point(lon,lat);
    lon=Math.max(123,Math.min(133,drag.anchorLon-(p.x-cx)/(scale*.82)));
    lat=Math.max(32,Math.min(40,drag.anchorLat+(p.y-cy)/scale));
    drawSoon();
  };
  function endGesture(event){
    if(!contacts.has(event.pointerId))return;
    const bounds=el.getBoundingClientRect();
    const tapped=event.type==='pointerup'&&!drag.moved&&Math.hypot(event.clientX-bounds.left-drag.x,event.clientY-bounds.top-drag.y)<=8;
    contacts.delete(event.pointerId);
    if(contacts.size){startGesture(true);drawSoon();}
    else{drag=null;if(tapped)tapMap();}
  }
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=endGesture;
  function sizeNativeMap(){
    const width=surface.clientWidth,height=surface.clientHeight;
    if(width===nativeWidth&&height===nativeHeight)return false;
    nativeWidth=width;nativeHeight=height;
    native.setSize(new window.naver.maps.Size(width,height));
    return true;
  }
  const resize=new ResizeObserver(entries=>{
    if(native){
      const center=native.getCenter();
      const resized=sizeNativeMap();
      const folded=sheet.dataset.sheet==='peek'&&sheetLayout.matches;
      if(selectedVenue&&!folded&&entries.some(entry=>entry.target===el.parentElement))reframe();
      else if(resized)native.setCenter(center);
      drawSoon();
    }else paint();
  });
  resize.observe(el.parentElement);resize.observe(surface);
  const overlays=new ResizeObserver(drawSoon);
  for(const overlay of [sheet,document.querySelector('.map-legend')])overlays.observe(overlay);
  layer.onclick=()=>{
    if(!native)return;
    const satellite=layer.getAttribute('aria-pressed')!=='true';
    const types=window.naver.maps.MapTypeId;
    native.setMapTypeId(satellite?types.HYBRID:types.NORMAL);
    layer.setAttribute('aria-pressed',String(satellite));layer.setAttribute('aria-label',satellite?'일반 지도로 전환':'위성 지도로 전환');
    layer.querySelector('span').textContent=satellite?'일반':'위성';
  };
  function loadRegionalAtlas(){
    if(native||atlas||atlasRequested)return;
    atlasRequested=true;
    fetch('./assets/korea-atlas.json').then(r=>r.ok?r.json():null).then(data=>{
      if(data&&['boundaries','roads','majorRoads','rivers','places'].every(key=>Array.isArray(data[key]))){atlas=data;drawSoon();}
    }).catch(()=>{}).finally(()=>{atlasRequested=false;});
  }
  function loadCoast(){
    if(coast.length||coastPending)return;
    coastPending=true;
    fetch('./assets/coast.json').then(r=>r.ok?r.json():null).then(data=>{
      if(Array.isArray(data)&&data.length){coast=data;drawSoon();}
    }).catch(()=>{}).finally(()=>{coastPending=false;});
  }
  loadCoast();
  if(!naverKey)loadRegionalAtlas();else setTimeout(loadRegionalAtlas,2500);
  if(naverKey){
    const host=document.querySelector('#navermap');
    // Pin buttons live outside the SDK so they can share focus with the list.
    // Let the map handle wheel and trackpad gestures at the same pointer position.
    function wheelThroughPin(event){
      if(!native)return;
      const target=document.elementsFromPoint(event.clientX,event.clientY).find(node=>host.contains(node));
      if(!target)return;
      event.preventDefault();
      // Some SDK builds bind the legacy mousewheel event on their tile pane.
      if(target.dispatchEvent(new WheelEvent('wheel',event))){
        target.dispatchEvent(new WheelEvent('mousewheel',event));
      }
    }
    for(const layer of [pins,document.querySelector('#drive-thru-pins')]){
      layer.addEventListener('wheel',wheelThroughPin,{passive:false});
    }
    const label=document.querySelector('#map-label');
    const credit=document.querySelector('#map-credit');
    const background=document.querySelector('#map-background');
    let denied=false,provider=null,preferRegional=false,coverageTimer,requestScript=null,sdkFailed=false;
    let preparedView='',preparedFrame=null;
    function tilesCoverMap(){
      const hostBox=host.getBoundingClientRect(),area=viewport();
      const left=hostBox.left+area.left,top=hostBox.top+area.top;
      const width=Math.min(area.w,hostBox.right-left),height=Math.min(area.h,hostBox.bottom-top);
      if(width<=0||height<=0)return false;
      const tiles=[...host.querySelectorAll('img')].filter(image=>image.complete&&image.naturalWidth>=128&&image.naturalHeight>=128)
        .map(image=>image.getBoundingClientRect());
      const covered=(x,y)=>tiles.some(tile=>x>=tile.left&&x<tile.right&&y>=tile.top&&y<tile.bottom);
      if(!covered(left+width/2,top+height/2))return false;
      // Sample the exposed map, so duplicate label layers and offscreen edge tiles cannot inflate coverage.
      let count=0;
      for(let row=0;row<5;row++)for(let col=0;col<5;col++){
        if(covered(left+(col+.5)*width/5,top+(row+.5)*height/5))count++;
      }
      return count>=15;
    }
    function showRegional(){
      nativeZooming=false;zoomBase=null;
      const center=native&&visibleNativeCenter();
      const level=native?.getZoom();
      preparedView='';native=null;nativeWidth=0;nativeHeight=0;el.hidden=false;host.inert=true;
      label.textContent='전국 위치도';credit.hidden=false;layer.disabled=true;
      layer.setAttribute('aria-pressed','false');layer.querySelector('span').textContent='위성';
      background.textContent='네이버 지도 다시 연결';loadRegionalAtlas();
      if(center){
        centerGeography(center.lng(),center.lat(),pixelsAtLevel(level,center.lat()));
      }else drawSoon();
    }
    function showTiles(){
      if(denied||preferRegional||native||!provider||preparingTiles||atlasZoomFrame)return;
      const view=viewport();
      const signature=[lon,lat,zoom,regionalMoved,selectedVenue?.id,selectionKey,reframe===fit,view.left,view.top,view.w,view.h].join('|');
      if(signature!==preparedView){
        preparedView=signature;preparingTiles=true;native=provider;
        try{
          if(regionalMoved)centerGeography(lon,lat,geometry().scale);
          else reframe();
        }finally{native=null;preparingTiles=false;}
        cancelAnimationFrame(preparedFrame);
        preparedFrame=requestAnimationFrame(()=>{preparedFrame=null;showTiles();});
        return;
      }
      if(preparedFrame!==null||!tilesCoverMap())return;
      regionalMoved=false;
      native=provider;host.inert=false;el.hidden=true;credit.hidden=true;label.textContent='네이버 지도';
      background.textContent='기본 위치도 보기';layer.disabled=!native.setMapTypeId;
      const hybrid=native.getMapTypeId?.()===window.naver.maps.MapTypeId.HYBRID;
      layer.setAttribute('aria-pressed',String(hybrid));layer.setAttribute('aria-label',hybrid?'일반 지도로 전환':'위성 지도로 전환');
      layer.querySelector('span').textContent=hybrid?'일반':'위성';
      drawSoon();
    }
    syncProvider=showTiles;
    function checkCoverage(){
      clearTimeout(coverageTimer);
      if(native)coverageTimer=setTimeout(()=>{if(native&&!tilesCoverMap())showRegional();},4000);
    }
    background.onclick=()=>{
      if(native){preferRegional=true;showRegional();}
      else{preferRegional=false;recoverSdk();}
    };
    window.navermap_authFailure=()=>{
      denied=true;showRegional();host.hidden=true;background.hidden=true;
    };
    function failedRequest(){
      if(denied)return;
      sdkFailed=true;provider=null;showRegional();host.hidden=true;background.hidden=false;
    }
    function mountNaverMap(){
      if(denied||provider||!window.naver?.maps?.Map)return;
      try{
        const n=window.naver.maps;
        host.hidden=false;host.inert=true;
        const position=sheetLayout.matches?n.Position?.TOP_LEFT:n.Position?.TOP_CENTER;
        const controls=position!=null?{logoControlOptions:{position},mapDataControlOptions:{position},scaleControl:false}:{};
        provider=new n.Map(host,{center:new n.LatLng(seoul.lat,seoul.lon),zoom:homeLevel(),...controls});
        if(denied)return;
        background.hidden=false;background.textContent='네이버 지도 다시 연결';
        host.addEventListener('load',showTiles,true);host.addEventListener('error',checkCoverage,true);
        n.Event.addListener(provider,'tilesloaded',()=>{showTiles();if(native&&!nativeZooming)drawSoon();});
        let motionTimeout;
        const settleZoom=()=>{clearTimeout(motionTimeout);nativeZooming=false;drawSoon();};
        const followZoom=()=>{
          if(!native)return;
          if(!nativeZooming&&zoomBase){
            const known=new Set(zoomBase.tiles.map(tile=>tile.image));
            zoomBase.tiles.push(...visibleZoomTiles().filter(tile=>!known.has(tile.image)));
          }
          nativeZooming=true;drawSoon();
          // A canceled touch can end without an idle event.
          clearTimeout(motionTimeout);motionTimeout=setTimeout(settleZoom,1000);
        };
        for(const event of ['pinch','pinchstart','zooming'])n.Event.addListener(provider,event,followZoom);
        n.Event.addListener(provider,'idle',()=>{settleZoom();checkCoverage();});
        for(const event of ['bounds_changed','zoom_changed'])n.Event.addListener(provider,event,drawSoon);
        for(const type of ['tap','click'])n.Event.addListener(provider,type,()=>{if(native)tapMap();});
        showTiles();
      }catch{failedRequest();}
    }
    // The SDK can call its callback before its script has published window.naver.
    window.initCinemaNaverMap=()=>queueMicrotask(mountNaverMap);
    const url=new URL('https://oapi.map.naver.com/openapi/v3/maps.js');
    url.search=new URLSearchParams({ncpKeyId:naverKey,callback:'initCinemaNaverMap'});
    function requestSdk(){
      if(denied||provider||(requestScript&&!sdkFailed))return;
      requestScript?.remove();sdkFailed=false;
      const script=document.createElement('script');requestScript=script;
      script.src=url.href;script.onload=()=>{mountNaverMap();if(!provider&&!denied)failedRequest();};
      script.onerror=()=>{if(requestScript===script)failedRequest();};
      document.head.append(script);
    }
    recoverSdk=()=>{
      if(denied||preferRegional||native)return;
      if(sdkFailed)requestSdk();else if(provider){provider.refresh?.(true);showTiles();}
    };
    requestSdk();
  }
  function centerOn(x,y,scale,visibleCenter=false,pan=false){
    stopAtlasZoom();
    if(native){
      const area=surface;
      sizeNativeMap();
      const n=window.naver.maps,coord=new n.LatLng(y,x);
      if(!pan||preparingTiles)native.updateBy(coord,scale);
      else if(scale!==native.getZoom())native.updateBy(native.getCenter(),scale);
      if(visibleCenter){
        const projection=native.getProjection(),point=projection.fromCoordToOffset(coord),view=viewport();
        const [cx,cy]=focusPoint(view);
        const center=projection.fromOffsetToCoord(new n.Point(point.x+area.clientWidth/2-cx,point.y+area.clientHeight/2-cy));
        if(pan && !preparingTiles && !matchMedia('(prefers-reduced-motion: reduce)').matches)native.panTo(center,{duration:220});
        else native.setCenter(center);
      }
    }
    else{lon=x;lat=y;zoom=scale;}
    drawSoon();
  }
  function visibleNativeCenter(){
    const projection=native.getProjection?.();
    if(!projection?.fromOffsetToCoord)return null;
    const center=projection.fromCoordToOffset(native.getCenter());
    const [x,y]=focusPoint(viewport());
    return projection.fromOffsetToCoord(new window.naver.maps.Point(center.x+x-surface.clientWidth/2,center.y+y-surface.clientHeight/2));
  }
  function frameStops(){
    if(!selectedVenue)return;
    const stops=nearbyStops(selectedVenue,day).filter(s=>Number.isFinite(s.lon)&&Number.isFinite(s.lat));
    const points=[selectedVenue,...stops,...stops.flatMap(stopRoute)];
    const xs=points.map(p=>p.lon),ys=points.map(p=>p.lat);
    const west=Math.min(...xs),east=Math.max(...xs),south=Math.min(...ys),north=Math.max(...ys);
    if(native){frameBounds(west,south,east,north,16,108,116);return;}
    const x=(west+east)/2,y=(south+north)/2,view=viewport();
    const scale=Math.min(pixelsAtLevel(16,y),
      Math.max(32,view.w-108)/(.82*Math.max(.0001,east-west)),
      Math.max(32,view.h-116)/Math.max(.0001,north-south));
    centerGeography(x,y,scale);
  }
  function restoreCamera(view){
    if(!view)return false;
    if(view.native===Boolean(native)){
      if(!native)regionalMoved=true;
      centerOn(view.lon,view.lat,view.scale);return true;
    }
    if(!view.visible)return false;
    const {x,y,pixelsPerDegree}=view.visible;
    centerGeography(x,y,pixelsPerDegree);return true;
  }
  focusSeoul();
  return {
    closeGroup,
    dismissStop:stopsLayer.dismiss,
    focusStops(){
      if(!nearbyStops(selectedVenue,day).length)return;
      closeGroup();stopsLayer.dismiss();useView(frameStops);
      paint();
      document.querySelector('#drive-thru-pins button')?.focus({preventScroll:true});
    },
    recoverResources(){loadCoast();if(!native)loadRegionalAtlas();recoverSdk();},
    captureVisibleView(){
      if(!native)return {pixelsPerDegree:geometry().scale};
      const coord=visibleNativeCenter();
      return coord?{coord,level:native.getZoom()}:null;
    },
    restoreVisibleView(view){
      if(view?.coord&&native)centerOn(view.coord.lng(),view.coord.lat(),view.level,true);
      else if(view?.pixelsPerDegree&&!native){
        const area=viewport();
        zoom=view.pixelsPerDegree/Math.min(area.w/3.85,area.h/5.8);
        drawSoon();
      }
    },
    capture(){
      const country=reframe===fit;
      if(!native)return {lon,lat,scale:zoom,native:false,reframe,country,visible:{x:lon,y:lat,pixelsPerDegree:geometry().scale}};
      const p=native.getCenter(),anchor=visibleNativeCenter()||p,level=native.getZoom();
      return {lon:p.lng(),lat:p.lat(),scale:level,native:true,reframe,country,visible:{x:anchor.lng(),y:anchor.lat(),pixelsPerDegree:pixelsAtLevel(level,anchor.lat())}};
    },
    restore(view,key){
      focusKey=key||null;
      stopsLayer.dismiss();
      selectedVenue=null;closeGroup();
      reframe=view?.reframe||(view?.country?fit:focusResults);
      sheet.toggleAttribute('data-country',reframe===fit);
      if(!restoreCamera(view)){reframe();drawSoon();}
    },
    around(coords,t){
      closeGroup();
      useView(()=>{
        if(!native){centerOn(t.lon,t.lat,6);return;}
        const n=window.naver.maps;
        const bounds=new n.LatLngBounds(new n.LatLng(coords.latitude,coords.longitude),new n.LatLng(coords.latitude,coords.longitude));
        bounds.extend(new n.LatLng(t.lat,t.lon));
        native.fitBounds(bounds,{...nativePadding(),maxZoom:13});drawSoon();
      });
    },
    focusVenue(t,{keepVisible=false,position}={}){
      stopAtlasZoom();
      stopsLayer.dismiss();
      selectedVenue=t;closeGroup();
      const centerVenue=()=>{
        const view=viewport(),base=Math.min(view.w/3.85,view.h/5.8);
        const atlasLimit=Math.min(view.w,view.h)/(1.2*base);
        centerOn(t.lon,t.lat,native?Math.max(11,native.getZoom()):Math.min(Math.max(zoom,2.2),atlasLimit),true,true);
      };
      if(restoreCamera(position)){
        reframe=centerVenue;sheet.toggleAttribute('data-country',Boolean(position.country));return;
      }
      if(keepVisible){
        paint();
        if(pins.querySelector('.pin.chosen')){
          // The folded preview shares the browsing camera even when the tile provider changes.
          if(!native)regionalMoved=true;
          reframe=centerVenue;return;
        }
      }
      regionalMoved=false;useView(centerVenue);
    },
    update(items,isFiltered,newDay,clockOnly,currentVenue){
      const changedDay=day!==newDay;
      if(selectedVenue&&selectedVenue.id===currentVenue?.id)selectedVenue=currentVenue;
      venues=items;filtered=isFiltered;day=newDay;
      if(changedDay&&reframe===frameStops)frameStops();
      const key=items.map(t=>t.id).join('|');
      if(key!==selectionKey){
        const preserveCamera=selectionKey===null&&!isFiltered&&(regionalMoved||reframe===fit);
        selectionKey=key;
        if(!clockOnly){closeGroup();if(!selectedVenue&&!preserveCamera)useView(focusResults);}
      }
      drawSoon();
    }
  };
}
