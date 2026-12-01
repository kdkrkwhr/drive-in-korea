import assert from 'node:assert/strict';
import {labels,validRow,eveningSlots,koreaDay,weekDays} from '../model.mjs';
const date = v=>typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const url = v=>typeof v==='string' && /^https?:\/\//i.test(v) && !!new URL(v).hostname;
const stamp = v=>typeof v==='string' && /(?:Z|[+-]\d\d:\d\d)$/.test(v) && !isNaN(Date.parse(v));
const optionalText=v=>v===null || (typeof v==='string' && v.trim().length>0);
function validateMaster(t) {
  assert.equal(t.operationStatus,t.closureType==='longTermSuspension'?'closed':t.operation,'operationStatus');
  if(t.kobisUrl)assert(/^https:\/\/www\.kobis\.or\.kr\/kobis\/business\/mast\/thea\/findTheaterSchedule\.do\?wideareaCd=\d{7}&basareaCd=\d{9}(?:&theaCd=\d{6})?$/.test(t.kobisUrl),'kobisUrl');
  assert(t.fmFrequency===null || /^\d{2,3}\.\dMHz$/.test(t.fmFrequency) && parseFloat(t.fmFrequency)>=76 && parseFloat(t.fmFrequency)<=108,'fmFrequency');
  assert(t.capacity===null || Number.isInteger(t.capacity) && t.capacity>0,'capacity');
  for(const k of ['price','seatTip'])assert(optionalText(t[k]),k);
  assert(t.bookingUrl===null || url(t.bookingUrl),'bookingUrl');
  for(const k of ['snacks','delivery','restrooms'])assert(optionalText(t.facilities[k]),k);
  assert(typeof t.statusNote==='string'&&t.statusNote.trim());
  assert(Array.isArray(t.licenseRecords) && t.licenseRecords.length);
  for(const r of t.licenseRecords)assert(r.id&&r.district&&r.name&&r.address&&r.status&&date(r.modified));
  if(t.references)assert(t.references.every(url));
  if(t.priceSource)assert(url(t.priceSource),'priceSource');
}
function validateMovie(row) {
  assert(row.rating===null || ['전체관람가','12세이상관람가','15세이상관람가','청소년관람불가'].includes(row.rating),'rating');
  assert(row.runtime===null || Number.isInteger(row.runtime) && row.runtime>0 && row.runtime<=1440,'runtime');
  assert(row.posterUrl===null || url(row.posterUrl) && new URL(row.posterUrl).protocol==='https:' && !new URL(row.posterUrl).username && !new URL(row.posterUrl).password,'posterUrl');
  if(row.metadataSource)assert(url(row.metadataSource));
}
function validateSchedule(s,t,version){
  assert(date(s.date)&&Object.hasOwn(labels.schedule,s.status));assert(Array.isArray(s.shows));
  if(s.reason)assert(['noSource','sourceError','imageNotice','undatedProgram','noDatedProgram','noDirectoryMatch','noBookingDate'].includes(s.reason));
  if(s.kobis){
    const k=s.kobis;
    assert(k.directory===t.kobisUrl&&url(k.url)&&['listed','empty','unlisted','error'].includes(k.status));
    assert(k.checkedAt===null?k.status==='error':stamp(k.checkedAt));
    assert(Array.isArray(k.shows)&&k.shows.every(validRow)&&(k.shows.length>0)===(k.status==='listed'));
  }
  for(const k of ['noticeUrl','evidenceUrl'])if(s[k])assert(url(s[k]));
  if(s.listedShows)assert(s.status==='unavailable'&&stamp(s.checkedAt)&&url(s.source)&&Array.isArray(s.listedShows)&&s.listedShows.every(validRow));
  assert(s.checkedAt==null||stamp(s.checkedAt));assert(s.source==null||url(s.source));
  if(s.status==='confirmed'||s.status==='none'){assert(url(s.source)&&stamp(s.checkedAt));assert(['paused','closed'].includes(t.operation)===false);}
  if(s.status==='confirmed'){assert(s.shows.length&&s.shows.every(validRow));assert.equal(new Set(s.shows.map(r=>r.time+'|'+r.title)).size,s.shows.length);}
  else assert.equal(s.shows.length,0);
  if(version===2)s.shows.forEach(validateMovie);
}
export function validate(data){
  assert([1,2].includes(data.version));assert(stamp(data.updatedAt));assert(Array.isArray(data.theaters)&&data.theaters.length);
  const ids=new Set();
  for(const t of data.theaters){
    assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t.id)&&!ids.has(t.id),'duplicate or invalid id');ids.add(t.id);
    for(const key of ['name','address','city','region'])assert(typeof t[key]==='string'&&t[key].trim(),key);
    for(const key of ['operation','suv','booking','food'])assert(Object.hasOwn(labels[key],t[key]),key);
    assert(date(t.checked)&&url(t.source));assert(t.lat>=32&&t.lat<=39&&t.lon>=124&&t.lon<=132);
    for(const k of ['scheduleUrl','bookingUrl'])if(t[k])assert(url(t[k]));
    if(data.version===2)validateMaster(t);
    if(t.arrival){
      const a=t.arrival;
      assert(typeof a.name==='string' && a.name.trim() && url(a.source) && date(a.checked));
      if(a.address!==undefined)assert(typeof a.address==='string'&&a.address.trim(),'arrival address');
      if(a.naverUrl)assert(new URL(a.naverUrl).origin==='https://map.naver.com','arrival map');
      if(a.lat!==undefined||a.lon!==undefined||!a.address){
        assert(Number.isFinite(a.lat) && a.lat>=32 && a.lat<=39 && Number.isFinite(a.lon) && a.lon>=124 && a.lon<=132);
      }
    }
    validateSchedule(t.schedule,t,data.version);
    if(t.upcomingSchedules!==undefined){
      assert(Array.isArray(t.upcomingSchedules),'upcomingSchedules');
      assert.deepEqual(t.upcomingSchedules.map(s=>s.date),weekDays(t.schedule.date).slice(1),'future schedule dates');
      for(const s of t.upcomingSchedules)validateSchedule(s,t,data.version);
    }
    if(t.weather){
      const w=t.weather;assert(date(w.date)&&stamp(w.issuedAt)&&koreaDay(new Date(w.issuedAt))<=w.date);
      const allowed=eveningSlots(w.date);assert(Array.isArray(w.hours)&&w.hours.length>0&&w.hours.length<=6);
      assert.equal(new Set(w.hours.map(h=>h.at)).size,w.hours.length);
      for(const h of w.hours){assert(allowed.includes(h.at)&&Number.isFinite(h.temp)&&h.temp>=-60&&h.temp<=60);assert(h.pop==null||(Number.isFinite(h.pop)&&h.pop>=0&&h.pop<=100));}
    }
  }return data;
}
