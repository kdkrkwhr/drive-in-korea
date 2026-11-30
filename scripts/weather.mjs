import {eveningSlots,koreaDay} from '../model.mjs';
// Lambert conformal grid used by KMA's village forecast, in 5 km cells.
export function grid(lat,lon){
  const rad=Math.PI/180, re=6371.00877/5;
  const tan=a=>Math.tan(Math.PI/4+a*rad/2);
  const sn=Math.log(Math.cos(30*rad)/Math.cos(60*rad))/Math.log(tan(60)/tan(30));
  const sf=Math.pow(tan(30),sn)*Math.cos(30*rad)/sn;
  const ro=re*sf/Math.pow(tan(38),sn),ra=re*sf/Math.pow(tan(lat),sn),theta=(lon-126)*rad*sn;
  return {nx:Math.floor(ra*Math.sin(theta)+43.5),ny:Math.floor(ro-ra*Math.cos(theta)+136.5)};
}
export function cycle(now){
  // Allow 15 minutes for the new cycle to be published.
  const local=new Date(now.getTime()+(9*60-15)*60000);
  local.setUTCHours(local.getUTCHours()-(local.getUTCHours()+1)%3,0,0,0);
  return {base_date:local.toISOString().slice(0,10).replaceAll('-',''),base_time:String(local.getUTCHours()).padStart(2,'0')+'00',issuedAt:local.toISOString().slice(0,19)+'+09:00'};
}
export function weatherFrom(items,day,issuedAt){
  const hours=eveningSlots(day).map(at=>{const date=at.slice(0,10).replaceAll('-',''),time=at.slice(11).replace(':','');const pick=category=>{const row=items.find(v=>v.fcstDate===date&&v.fcstTime===time&&v.category===category);return row&&row.fcstValue!==''&&Number.isFinite(+row.fcstValue)?+row.fcstValue:null;};const pty=pick('PTY'),sky=pick('SKY');const condition=pty===3?'snow':pty>0?'rain':sky===1?'clear':sky>=3?'cloud':null;return {at,temp:pick('TMP'),pop:pick('POP'),condition};}).filter(h=>h.temp!==null);return hours.length?{date:day,issuedAt,hours}:null;
}
export async function getWeather(t,now,key){
  if(key){
    try {const forecast=await kmaForecast(t,now,key);if(forecast)return {...forecast,provider:'KMA'};}
    catch {console.warn('KMA unavailable, using MET Norway:',t.id);}
  }
  const u=new URL('https://api.met.no/weatherapi/locationforecast/2.0/compact');
  u.search=new URLSearchParams({lat:t.lat.toFixed(4),lon:t.lon.toFixed(4)});
  const r=await fetch(u,{signal:AbortSignal.timeout(15000),headers:{'User-Agent':'DriveInKorea/1.0 https://github.com/kdkrkwhr/drive-in-korea'}});
  if(!r.ok)throw Error('Secondary forecast unavailable');
  return metForecast((await r.json()).properties,koreaDay(now));
}
export function metForecast(properties,day){
  const slots=eveningSlots(day), hours=[];
  for(const entry of properties.timeseries){
    const at=new Date(Date.parse(entry.time)+9*3600000).toISOString().slice(0,16);
    const temp=entry.data.instant.details.air_temperature;
    if(slots.includes(at)&&Number.isFinite(temp)){
      const forecast=entry.data.next_1_hours,code=forecast?.summary?.symbol_code||'';
      const condition=/snow|sleet/.test(code)?'snow':/rain|thunder/.test(code)?'rain':/cloud|fog/.test(code)?'cloud':/clearsky|fair/.test(code)?'clear':null;
      hours.push({at,temp,condition,pop:forecast?.details?.probability_of_precipitation??null,precip:forecast?.details?.precipitation_amount??null});
    }
  }
  return hours.length?{date:day,provider:'MET Norway',issuedAt:properties.meta.updated_at,hours}:null;
}
async function kmaForecast(t,now,key){
  const {issuedAt,...base}=cycle(now);
  const u=new URL('https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst');
  u.search=new URLSearchParams({...base,...grid(t.lat,t.lon),serviceKey:key,numOfRows:'1000',pageNo:'1',dataType:'JSON'});
  const r=await fetch(u,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('weather request failed');
  const body=(await r.json()).response;if(body?.header?.resultCode!=='00')throw Error('KMA response unavailable');
  return weatherFrom(body.body.items.item,koreaDay(now),issuedAt);
}
