import assert from 'node:assert/strict';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {setTimeout as pause} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {koreaDay,weekDays,isStopped} from '../model.mjs';
import {routePoints} from '../drive-thru.mjs';

const site='https://www.starbucks.co.kr/store/';
const mcd='https://www.mcdonalds.co.kr/api/v1/kor/store/list';
const userAgent='DriveInKorea/1.0 (+https://github.com/kdkrkwhr/drive-in-korea)';

async function json(url,form){
  const res=await fetch(url,{headers:{'User-Agent':userAgent,Accept:'application/json'},
    ...(form?{method:'POST',body:new URLSearchParams(form)}:{}),signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw Error(res.status+' '+new URL(url).pathname);
  return res.json();
}

async function directories(){
  // The center and 500 km search match the nationwide DT filter in the store locator.
  const coffee=await json(site+'getStore.do',{T01:'1',istart:'1',iend:'1000',in_distance:'500',
    ins_lat:'36.5',ins_lng:'127.5',in_biz_cds:'0',in_scodes:'0',p_sido_cd:'',p_gugun_cd:'',
    in_biz_cd:'',search_text:'',disp:'',set_date:''});
  assert(coffee.list?.length>0&&coffee.list.length<1000,'Incomplete Starbucks directory');
  const stores=coffee.list.filter(x=>x.theme_state?.split('@').includes('T01')).map(x=>({
    key:'starbucks-'+x.s_biz_code,name:x.s_name,lat:Number(x.lat),lon:Number(x.lot),address:x.doro_address||x.addr
  }));
  assert(stores.length,'Missing Starbucks DT flags');
  const burgers=[];
  let total;
  for(let page=1;;page++){
    const {resultObject}=await json(mcd+'?view_rows=500&page='+page);
    total??=resultObject.totalCount;
    assert(resultObject.totalCount===total&&resultObject.list.length,'Incomplete McDonald’s directory');
    burgers.push(...resultObject.list);
    if(burgers.length>=total)break;
  }
  assert(total>0&&new Set(burgers.map(x=>x.seq)).size===total&&burgers.length===total,'Incomplete McDonald’s pagination');
  const drive=burgers.filter(x=>x.status==='Y'&&x.storeServiceList?.some(s=>s.korName==='맥드라이브'&&s.serviceStatus==='Y'));
  assert(drive.length,'Missing McDrive service flags');
  stores.push(...drive.map(x=>({key:'mcdonalds-'+x.seq,name:x.korName,lat:Number(x.lat),lon:Number(x.lng),
    address:x.loadKor||x.addressKor,hours:x.workTime||'',note:x.workTimeEtcKor||''})));
  return stores.filter(s=>s.name&&s.address&&s.lat>=33&&s.lat<=39&&s.lon>=124&&s.lon<=132);
}

export function straightMeters(a,b){
  const rad=Math.PI/180;
  const h=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
  return 12742017.6*Math.asin(Math.sqrt(h));
}
const samePoint=(a,b)=>a?.lat===b.lat&&a?.lon===b.lon;

export function weeklyHours(rows,day){
  const hours={};
  const weekdays=['SUN','MON','TUE','WED','THU','FRI','SAT'];
  for(const date of weekDays(day)){
    const weekday=weekdays[new Date(date+'T12:00Z').getUTCDay()];
    const row=rows.find(r=>Number(r.store_time_day)===Number(date.slice(-2))&&r.store_time_week_str===weekday);
    if(!row)continue;
    const match=/^(\d{2})([0-5]\d)-(\d{2})([0-5]\d)$/.exec(row.store_opentime?.replace(/\s/g,'')||'');
    if(row.store_time_hlytag==='4')hours[date]='휴점';
    else if(match)hours[date]=match[1]+':'+match[2]+'~'+match[3]+':'+match[4];
  }
  return hours;
}

export function roadRoute(data,stop,venue){
  const route=data.routes?.[0],points=routePoints(route?.geometry);
  if(data.code!=='Ok' || !points.length || ![route.distance,route.duration].every(n=>Number.isFinite(n)&&n>=0))return null;
  if(straightMeters(stop,points[0])>201 || straightMeters(venue,points.at(-1))>201)return null;
  return {roadPath:route.geometry,seconds:Math.round(route.duration),roadMeters:Math.round(route.distance)};
}

async function updateRoutes(venue,missing){
  for(const stop of missing){
    // Keep the shape, distance and time from the same store-to-cinema journey.
    const coords=[stop,venue].map(p=>p.lon+','+p.lat).join(';');
    try{
      const data=await json('https://routing.openstreetmap.de/routed-car/route/v1/driving/'+coords+'?overview=full&geometries=polyline&radiuses=200;200');
      const route=roadRoute(data,stop,venue);
      if(route)Object.assign(stop,route);
      else console.warn('No verified drive-thru route:',stop.key);
    }catch(error){console.warn('Drive-thru route lookup:',stop.key,error.message);}
    await pause(1100);
  }
}

async function refresh(){
  const file='theater-data/drive-thru.json';
  const previous=JSON.parse(await readFile(file,'utf8'));
  const theaters=JSON.parse(await readFile('theater-data/theaters-master.json','utf8'));
  const stores=await directories(),day=koreaDay(),venues={};
  const pastHours=new Map(Object.values(previous.venues).flatMap(v=>v.stops).map(s=>[s.key,s]));
  const hours=new Map();
  for(const t of theaters.filter(t=>!isStopped(t))){
    const {lat,lon}=Number.isFinite(t.arrival?.lat)&&Number.isFinite(t.arrival?.lon)?t.arrival:t;
    const venue={lat,lon,stops:[]},old=previous.venues[t.id],missing=[];
    for(const store of stores){
      const distance=straightMeters(store,venue);
      if(distance>5000)continue;
      const stop={...store,airMeters:Math.round(distance)};
      const prior=old?.stops.find(p=>p.key===store.key);
      if(samePoint(old,venue)&&samePoint(prior,stop)&&Number.isFinite(prior.seconds)&&Number.isFinite(prior.roadMeters)){
        stop.seconds=prior.seconds;stop.roadMeters=prior.roadMeters;
        if(prior.roadPath)stop.roadPath=prior.roadPath;
      }
      if(!stop.roadPath)missing.push(stop);
      if(store.key.startsWith('starbucks-')){
        if(!hours.has(store.key)){
          const priorHours=pastHours.get(store.key);
          let saved={dtHours:priorHours?.dtHours||{},hoursCheckedOn:priorHours?.hoursCheckedOn||null};
          try{
            const res=await json(site+'getStoreTime.do',{in_biz_cd:store.key.slice(10),in_store_type:'D'});
            const dtHours=weeklyHours(res.list,day);
            assert(Object.keys(dtHours).length,'No dated DT hours');
            saved={dtHours,hoursCheckedOn:day};
          }catch(error){console.warn(store.key,error.message);}
          hours.set(store.key,saved);
          await pause(300);
        }
        Object.assign(stop,hours.get(store.key));
      }
      venue.stops.push(stop);
    }
    await updateRoutes(venue,missing);
    venue.stops.sort((a,b)=>a.key.localeCompare(b.key));
    venues[t.id]=venue;
  }
  await writeFile(file+'.tmp',JSON.stringify({checkedOn:day,venues},null,2)+'\n');
  await rename(file+'.tmp',file);
  console.log('Drive-thru directory checked for '+Object.keys(venues).length+' theaters on '+day);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await refresh();
