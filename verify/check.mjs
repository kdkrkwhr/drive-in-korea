import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gwangjuShows,yongbongsanShows} from '../scripts/schedules.mjs';
const id=process.argv[2];
const filename=process.argv[3];
const model=filename?await import('data:text/javascript;base64,'+(await readFile(filename)).toString('base64')):await import('../model.mjs');
const day='2026-11-30',source='https://gwangjudit.co.kr/movies';
const row={title:'폭설',time:'19:20'};
function venue(changes={}){
  return {operation:'open',name:'영화',city:'광주',address:'북구',region:'호남',schedule:{date:day,status:'confirmed',checkedAt:day+'T09:00:00+09:00',source,shows:[row],...changes}};
}
const claims={
  state(){for(const status of ['unavailable','unpublished','none','confirmed','other'])assert.equal(model.currentSchedule(venue({status}),day).status,status==='other'?'unavailable':status);},
  transitions(){assert.equal(model.koreaDay(new Date('2026-11-30T14:59:59Z')),day);assert.equal(model.koreaDay(new Date('2026-11-30T15:00:00Z')),'2026-12-01');},
  preconditions(){for(const bad of [{source:null},{checkedAt:null},{shows:[]},{shows:[{title:'',time:'19:20'}]}])assert.equal(model.currentSchedule(venue(bad),day).status,'unavailable');},
  postconditions(){for(const date of ['2026-11-29','2026-12-01'])assert.deepEqual(model.currentSchedule(venue(),date).shows,[]);},
  invariants(){for(const [d,next] of [[day,'2026-12-01'],['2026-12-31','2027-01-01'],['2028-02-29','2028-03-01']]){const hours=model.eveningSlots(d);assert.equal(hours.length,6);assert.equal(hours.at(-1),next+'T00:00');}},
  liveness(){const fresh=venue();assert(!model.matches(venue({status:'unpublished'}),{tonight:true},day));assert(model.matches(fresh,{tonight:true},day));},
  system(){const live=yongbongsanShows('오늘 밤 운행표 11월 30일 (월) 오늘 첫 상영 19:20 폭설 19:20 오늘 홍성 일몰 © 2026 용봉산자동차극장',day,day+'T00:00:00Z');assert.deepEqual(model.currentSchedule(venue({shows:live}),day).shows,[row]);const shows=gwangjuShows("2026년 11월 30일(월) 시간표 1회 '폭설' ☞pm7:20#",day);assert.deepEqual(model.currentSchedule(venue({shows}),day).shows,[row]);for(const operation of ['paused','closed'])assert.equal(model.currentSchedule({...venue({shows}),operation},day).shows.length,0);}
};
try{assert(Object.hasOwn(claims,id));claims[id]();console.log('PASS '+id);}catch(error){console.error('FAIL '+id+' '+error.message);process.exitCode=1;}

