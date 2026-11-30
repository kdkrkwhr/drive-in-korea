import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {details} from '../detail-view.mjs';
const model = process.argv[2] ? await import('data:text/javascript;base64,'+(await readFile(process.argv[2])).toString('base64')) : await import('../model.mjs');
const t={id:'example', name:'검증 극장', city:'제주', region:'제주', address:'도로', checked:'2026-11-30',
  source:'https://example.org',bookingUrl:'https://example.org/booking',operation:'open',suv:'conditional',booking:'online',food:'unknown',
  schedule:{date:'2026-11-30',status:'confirmed',source:'https://example.org',checkedAt:'2026-11-30T07:00:00+09:00',
  shows:[{time:'21:00',title:'마지막'},{time:'19:20',title:'첫 회차'},{time:'20:00',title:'다음 회차'}]}};
try {
  for(const [clock,expected] of [['19:19','19:20'],['19:20','20:00'],['19:40','20:00'],['20:00','21:00'],['21:00',undefined]]){
    const now=new Date('2026-11-30T'+clock+':00+09:00');
    assert.equal(model.visitInfo(t,now).next?.time,expected,'next at '+clock);
  }
  for(const operation of ['paused','closed']){
    const paused={...t,operation}; const now=new Date('2026-11-30T12:00:00+09:00');
    assert.equal(model.matches(paused,{}),false);assert.equal(model.matches(paused,{stopped:true}),true);
    const markup=details(paused,model.koreaDay(now),{now});
    assert(!markup.includes(t.bookingUrl));assert(markup.includes('운영 공지 보기'));assert.equal(model.visitInfo(paused,now).next,undefined);
  }
  console.log('PASS visit decisions');
} catch(error){console.error('FAIL visit decisions:',error.message);process.exitCode=1;}
