import assert from 'node:assert/strict';
import {labels,validRow,eveningSlots,koreaDay} from '../model.mjs';
const date = v=>typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const url = v=>typeof v==='string' && /^https?:\/\//i.test(v) && !!new URL(v).hostname;
const stamp = v=>typeof v==='string' && /(?:Z|[+-]\d\d:\d\d)$/.test(v) && !isNaN(Date.parse(v));
export function validate(data){
  assert.equal(data.version,1);assert(stamp(data.updatedAt));assert(Array.isArray(data.theaters)&&data.theaters.length);
  const ids=new Set();
  for(const t of data.theaters){
    assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t.id)&&!ids.has(t.id),'duplicate or invalid id');ids.add(t.id);
    for(const key of ['name','address','city','region'])assert(typeof t[key]==='string'&&t[key].trim(),key);
    for(const key of ['operation','suv','booking','food'])assert(Object.hasOwn(labels[key],t[key]),key);
    assert(date(t.checked)&&url(t.source));assert(t.lat>=32&&t.lat<=39&&t.lon>=124&&t.lon<=132);
    for(const k of ['scheduleUrl','bookingUrl'])if(t[k])assert(url(t[k]));
    if(t.arrival){
      const a=t.arrival;
      assert(typeof a.name==='string' && a.name.trim() && url(a.source) && date(a.checked));
      assert(Number.isFinite(a.lat) && a.lat>=32 && a.lat<=39 && Number.isFinite(a.lon) && a.lon>=124 && a.lon<=132);
    }
    const s=t.schedule;assert(date(s.date)&&Object.hasOwn(labels.schedule,s.status));assert(Array.isArray(s.shows));
    assert(s.checkedAt==null||stamp(s.checkedAt));assert(s.source==null||url(s.source));
    if(s.status==='confirmed'||s.status==='none'){assert(url(s.source)&&stamp(s.checkedAt));assert(['paused','closed'].includes(t.operation)===false);}
    if(s.status==='confirmed'){assert(s.shows.length&&s.shows.every(validRow));assert.equal(new Set(s.shows.map(r=>r.time+'|'+r.title)).size,s.shows.length);}
    else assert.equal(s.shows.length,0);
    if(t.weather){
      const w=t.weather;assert(date(w.date)&&stamp(w.issuedAt)&&koreaDay(new Date(w.issuedAt))<=w.date);
      const allowed=eveningSlots(w.date);assert(Array.isArray(w.hours)&&w.hours.length>0&&w.hours.length<=6);
      assert.equal(new Set(w.hours.map(h=>h.at)).size,w.hours.length);
      for(const h of w.hours){assert(allowed.includes(h.at)&&Number.isFinite(h.temp)&&h.temp>=-60&&h.temp<=60);assert(h.pop==null||(Number.isFinite(h.pop)&&h.pop>=0&&h.pop<=100));}
    }
  }return data;
}
