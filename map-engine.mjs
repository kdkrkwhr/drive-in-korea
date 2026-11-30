import {naverKey} from './runtime-config.mjs?v=bcdc6f4bd85c';
const cities = [['서울',126.978,37.566],['강릉',128.90,37.75],['대전',127.38,36.35],['대구',128.60,35.87],['광주',126.85,35.16],['부산',129.08,35.18],['제주',126.53,33.5]];
export async function setupMap(select){
  const el=document.querySelector('#atlasmap'), canvas=el.querySelector('canvas'), pins=document.querySelector('#pins');
  let coast=[],venues=[],zoom=1,lon=127.6,lat=36.0,native=null,markers=[],drag=null,selectionKey=null,filtered=false;
  const ctx=canvas.getContext('2d');
  function geometry(){
    const w=el.clientWidth,h=el.clientHeight, scale=Math.min(w/5.8,h/5.85)*zoom;
    return {w,h,scale,point:(x,y)=>[w/2+(x-lon)*scale*.82,h/2-(y-lat)*scale]};
  }
  function paint(){
    if(native)return;
    const {w,h,point}=geometry();if(!w||!h)return;
    const density = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * density);
    canvas.height = Math.round(h * density);
    ctx.scale(canvas.width / w, canvas.height / h);
    ctx.fillStyle='#d8e6e7';ctx.fillRect(0,0,w,h);
    ctx.lineWidth=1;ctx.strokeStyle='#c6d9dc';
    for(let x=117;x<141;x++){let [px]=point(x,lat);ctx.beginPath();ctx.moveTo(px,0);ctx.lineTo(px,h);ctx.stroke();}
    for(let y=26;y<47;y++){let [,py]=point(lon,y);ctx.beginPath();ctx.moveTo(0,py);ctx.lineTo(w,py);ctx.stroke();}
    ctx.fillStyle='#f5f1e3';ctx.strokeStyle='#a8b9ab';
    for(const ring of coast){ctx.beginPath();ring.forEach(([x,y],i)=>{const p=point(x,y);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);});ctx.closePath();ctx.fill();ctx.stroke();}
    ctx.font='12px system-ui';ctx.fillStyle='#506360';
    for(const [name,x,y] of cities){const p=point(x,y);ctx.fillText(name,p[0]+12,p[1]+12);}
    ctx.fillStyle='#628187';ctx.font='italic 14px Georgia';for(const [name,x,y] of [['황해',124.8,36.4],['동해',130.4,37.25],['남해',128.15,34.05]])ctx.fillText(name,...point(x,y));
    const groups=[];for(const t of venues){const [x,y]=point(t.lon,t.lat);if(x<0||y<0||x>w||y>h)continue;
      const near=groups.find(g=>Math.hypot(g.x-x,g.y-y)<(matchMedia('(pointer: coarse)').matches?45:29));
      if(near)near.items.push(t);else groups.push({x,y,items:[t]});}
    const fragment=document.createDocumentFragment();
    for(const {x,y,items} of groups){const btn=document.createElement('button');btn.type='button';btn.className='pin'+(items.length>1?' group':'');
      btn.style.left=x+'px';btn.style.top=y+'px';btn.textContent=items.length>1?items.length:'•';
      btn.title=items.length>1?items[0].city+' 인근 '+items.length+'곳 확대':items[0].name;btn.setAttribute('aria-label',btn.title);
      btn.onclick=()=>{if(items.length===1){select(items[0]);return;}lon=items.reduce((n,t)=>n+t.lon,0)/items.length;lat=items.reduce((n,t)=>n+t.lat,0)/items.length;zoom=Math.min(512,zoom*2.4);paint();};fragment.append(btn);
    }pins.replaceChildren(fragment);
  }
  function renderNative(){
    const n=window.naver.maps;markers.forEach(m=>m.setMap(null));markers=[];
    venues.forEach(t=>{const marker=new n.Marker({map:native,title:t.name,position:new n.LatLng(t.lat,t.lon)});n.Event.addListener(marker,'click',()=>select(t));markers.push(marker);});
  }
  function fit(){
    lon=127.6;lat=36;zoom=1;
    if(native){
      const n=window.naver.maps;
      const bounds=new n.LatLngBounds(new n.LatLng(33.18,125.6),new n.LatLng(38.45,129.8));
      native.fitBounds(bounds,24);
    }else paint();
  }
  function focusResults(){
    if(!filtered||!venues.length){fit();return;}
    const xs=venues.map(t=>t.lon),ys=venues.map(t=>t.lat);
    const west=Math.min(...xs),east=Math.max(...xs),south=Math.min(...ys),north=Math.max(...ys);
    lon=(west+east)/2;lat=(south+north)/2;
    if(native){
      const n=window.naver.maps;
      if(venues.length===1){native.setCenter(new n.LatLng(lat,lon));native.setZoom(12);}
      else native.fitBounds(new n.LatLngBounds(new n.LatLng(south,west),new n.LatLng(north,east)),40);
    }else{
      const {w,h}=geometry(),base=Math.min(w/5.8,h/5.85);
      zoom=Math.max(1,Math.min(16,(w-72)/(base*.82*Math.max(.001,east-west)),(h-72)/(base*Math.max(.001,north-south))));
    }
  }
  document.querySelector('#fit').onclick=fit;
  function scaleBy(dir){if(native)native.setZoom(native.getZoom()+dir);else{zoom=Math.max(1,Math.min(512,zoom*(dir>0?1.65:1/1.65)));paint();}}
  document.querySelector('#plus').onclick=()=>scaleBy(1);document.querySelector('#minus').onclick=()=>scaleBy(-1);
  el.onpointerdown=e=>{if(e.target.closest('button'))return;drag=[e.clientX,e.clientY,lon,lat];el.setPointerCapture(e.pointerId);};
  el.onpointermove=e=>{if(!drag)return;const {scale}=geometry();lon=Math.max(123,Math.min(133,drag[2]-(e.clientX-drag[0])/(scale*.82)));lat=Math.max(32,Math.min(40,drag[3]+(e.clientY-drag[1])/scale));paint();};
  el.onpointerup=el.onpointercancel=()=>{drag=null;};
  new ResizeObserver(()=>{
    if(native){
      const host=document.querySelector('#navermap');
      const center=native.getCenter();
      native.setSize(new window.naver.maps.Size(host.clientWidth,host.clientHeight));
      native.setCenter(center);
    }else paint();
  }).observe(el.parentElement);
  fetch('./assets/coast.json').then(r=>r.json()).then(data=>{coast=data;paint();}).catch(()=>{document.querySelector('#map-label').textContent='극장 위치 · 해안선 로드 실패';});
  if(naverKey){
    const script=document.createElement('script');
    const host=document.querySelector('#navermap');
    const label=document.querySelector('#map-label');
    const credit=document.querySelector('#map-credit');
    let denied=false;
    const fallback=()=>{
      denied=true; native=null; el.hidden=false; host.hidden=true;
      label.textContent='전국 위치도'; credit.hidden=false; paint();
    };
    window.navermap_authFailure=fallback;
    function mountNaverMap(){
      if(denied || native || !window.naver?.maps?.Map) return;
      try{
        const n=window.naver.maps;
        host.hidden=false;
        native=new n.Map(host,{center:new n.LatLng(36,127.6),zoom:6});
        el.hidden=true;label.textContent='네이버 지도';credit.hidden=true;
        focusResults();renderNative();
      }catch{fallback();}
    }
    // The SDK can call its callback before its script has published window.naver.
    window.initCinemaNaverMap=()=>queueMicrotask(mountNaverMap);
    const url=new URL('https://oapi.map.naver.com/openapi/v3/maps.js');
    url.search=new URLSearchParams({ncpKeyId:naverKey,callback:'initCinemaNaverMap'});
    script.src=url.href;script.onload=mountNaverMap;script.onerror=fallback;
    document.head.append(script);
  }
  return {focusVenue(t){
    if(native){
      const pos=new window.naver.maps.LatLng(t.lat,t.lon);
      if(native.getZoom()<11) native.setZoom(11);
      native.setCenter(pos);
    }else{lon=t.lon;lat=t.lat;zoom=Math.max(zoom,6);paint();}
  },update(items,isFiltered){venues=items;filtered=isFiltered;
    const key=items.map(t=>t.id).join('|');
    if(key!==selectionKey){selectionKey=key;focusResults();}
    if(native)renderNative();else paint();
  }};
}

