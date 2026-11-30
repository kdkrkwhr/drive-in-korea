import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {currentSchedule,koreaDay,matches,eveningSlots,activeWeather} from '../model.mjs';
import {gwangjuShows,yongbongsanShows,extractEvents,acceptsEvidence} from '../scripts/schedules.mjs';
import {cycle,weatherFrom,grid} from '../scripts/weather.mjs';
import {validate} from '../scripts/validate.mjs';
import {details} from '../detail-view.mjs';
import {kobisLookup} from '../scripts/kobis.mjs';
const day='2026-11-30', row={title:'폭설',time:'19:20'};
const venue={id:'one',name:'광주 극장',region:'호남',city:'광주',address:'북구',operation:'open',suv:'conditional',booking:'both',food:'yes',schedule:{date:day,status:'confirmed',checkedAt:day+'T09:00:00+09:00',source:'https://example.org/',shows:[row]}};
test('KOBIS joins exact titles across result pages and resolves homonyms only by release date',async()=>{
  const listing=(code,name,total)=>`<span class="total">총 <em class="fwb">${total}</em>건</span><table><caption>검색 결과</caption><tr><td><a onclick="mstView('movie','${code}');return false;">${name}</a></td></tr></table>`;
  const detail=date=>`<div class="info_basic"><div class="thumb"><img src="/common/mast/movie/poster.jpg"></div><div class="desc">
    <dt>개봉일자</dt><dd>${date}</dd><dt>관람등급</dt><dd>15세이상관람가</dd><dt>상영시간</dt><dd>88분 31초</dd></div></div>`;
  const calls=[];
  const lookup=kobisLookup(async href=>{
    const params=new URL(href).searchParams;
    calls.push(href);
    if(params.has('movieCd'))return detail(params.get('movieCd')==='A1'?'2024-01-01':'2026-11-18');
    return params.get('curPage')==='1'?listing('A1','폭설',2):listing('B2','폭설',2);
  });
  assert.deepEqual(await lookup(row),row);
  const withDate={...row,releaseDate:'2026-11-18'};
  const [first,repeat]=await Promise.all([lookup(withDate),lookup({...withDate,title:'폭 설'})]);
  assert.equal(first.runtime,88);assert.equal(first.rating,'15세이상관람가');
  assert.equal(first.posterUrl,'https://www.kobis.or.kr/common/mast/movie/poster.jpg');
  assert.match(first.metadataSource,/movieCd=B2$/);assert.equal(repeat.metadataSource,first.metadataSource);
  assert.equal(new Set(calls).size,calls.length);
  const unmatched={...row,releaseDate:'2000-01-01'};
  assert.deepEqual(await lookup(unmatched),unmatched);
  const partial=kobisLookup(async()=>listing('X','폭설의 밤',1));
  assert.deepEqual(await partial(row),row);
  const offline=kobisLookup(async()=>{throw Error('offline');});
  const operator={...row,rating:'전체관람가',runtime:90,posterUrl:'https://example.org/operator.jpg'};
  assert.deepEqual(await offline(operator),operator);
  const unknown=kobisLookup(async href=>href.includes('movieCd=')?'<p>정보 없음</p>':listing('C1','폭설',1));
  assert.deepEqual(await unknown(operator),operator);
});
test('midnight KST expires confirmed rows, on the same open page and the static renderer',()=>{
  const before=koreaDay(new Date('2026-11-30T14:59:59Z')),after=koreaDay(new Date('2026-11-30T15:00:00Z'));
  assert.equal(before,day);assert.equal(after,'2026-12-01');assert.equal(currentSchedule(venue,before).shows.length,1);
  assert.deepEqual(currentSchedule(venue,after).shows,[]);assert(!details(venue,after).includes('19:20'));
});
test('unconfirmed, closed and unsubstantiated states cannot publish rows',()=>{
  for(const status of ['none','unavailable','unpublished','junk'])assert.equal(currentSchedule({...venue,schedule:{...venue.schedule,status}},day).shows.length,0);
  for(const operation of ['paused','closed'])assert.equal(currentSchedule({...venue,operation},day).shows.length,0);
  for(const change of [{checkedAt:null},{source:null},{shows:[{title:'영화',time:'25:00'}]}])assert.equal(currentSchedule({...venue,schedule:{...venue.schedule,...change}},day).shows.length,0);
});
test('search and vehicle restrictions compose with booking and dated filter',()=>{
  assert(matches(venue,{q:'광주극장',region:'호남',suv:'admit',booking:'online',food:'yes',tonight:true},day));
  assert(matches(venue,{q:'폭 설',region:'호남·제주'},day));
  assert(matches({...venue,region:'제주'},{region:'호남·제주'},day));
  assert(!matches(venue,{q:'폭설'},'2026-12-01'));
  assert(!matches(venue,{q:'폭설',region:'수도권'},day));
  assert(!matches(venue,{tonight:true},'2026-12-01'));assert(!matches(venue,{suv:'no'},day));
});
test('operator-specific date ranges and matching weekdays bind the correct notice and showtimes',()=>{
  const sample="2026년 11월 30일~12월1일(월화) 시간표* 1회 '폭설'(미스터리)☞pm7:202회 '슬픈열대'(액션)☞pm8:003회 '폭설'(미스터리)☞pm9:00#오시는당일";
  assert.deepEqual(gwangjuShows(sample,day),[row,{title:'슬픈열대',time:'20:00'},{title:'폭설',time:'21:00'}]);
  assert.equal(gwangjuShows(sample.replace('2026년 ',''),day).length,0);assert.equal(gwangjuShows(sample,'2037-11-30').length,0);assert.equal(gwangjuShows(sample,'2026-12-02').length,0);assert.equal(gwangjuShows(sample,'2025-11-30').length,0);
  assert.equal(gwangjuShows(sample.replace('pm9:00','불명'),day).length,0);
});
test('live daily program binds the response date, heading, weekday and publisher year',()=>{
  const text='오늘 밤 운행표 11월 30일 (월) 오늘 첫 상영 19:10 슬픈 열대 19:10 폭설 21:00 오늘 홍성 일몰 © 2026 용봉산자동차극장';
  assert.deepEqual(yongbongsanShows(text,day,'2026-11-30T01:00:00Z'),[{title:'슬픈 열대',time:'19:10'},{title:'폭설',time:'21:00'}]);
  assert.deepEqual(yongbongsanShows(text,'2037-11-30','2037-11-30T01:00:00Z'),[]);
  assert.deepEqual(yongbongsanShows(text,day,'2026-11-29T01:00:00Z'),[]);
});
test('generic extraction requires exact date title and time and ignores event cancellations',()=>{
  const evidence='2026.11.30 폭설 19:20';assert(acceptsEvidence({...row,evidence},day,evidence));
  for(const bad of ['2026.11.29 폭설 19:20','폭설 19:20','2026.11.30 폭설 19:20 22:00'])assert(!acceptsEvidence({...row,evidence:bad},day,bad));
  const event={'@type':'ScreeningEvent',workPresented:{name:'폭설'},startDate:'2026-11-30T10:20:00Z'};
  const html=x=>'<script type="application/ld+json">'+JSON.stringify(x)+'</script>';
  assert.deepEqual(extractEvents(html(event),day),[row]);for(const status of ['EventCancelled','EventPostponed','EventRescheduled'])assert.deepEqual(extractEvents(html({...event,eventStatus:'https://schema.org/'+status}),day),[]);
});
test('forecast spans exactly six KST slots including next year midnight; no stale weather',()=>{
  assert.deepEqual(grid(37.5665,126.978),{nx:60,ny:127});
  assert.equal(cycle(new Date('2026-11-30T07:00:00+09:00')).base_time,'0500');
  assert.equal(cycle(new Date('2026-01-01T01:00:00+09:00')).base_date,'20251231');
  const d='2026-12-31',slots=eveningSlots(d);assert.equal(slots.at(-1),'2027-01-01T00:00');
  const items=slots.map(at=>({fcstDate:at.slice(0,10).replaceAll('-',''),fcstTime:at.slice(11).replace(':',''),category:'TMP',fcstValue:'0'}));
  const weather=weatherFrom(items,d,d+'T05:00:00+09:00');assert.equal(activeWeather({weather},d).length,6);assert.deepEqual(activeWeather({weather},'2027-01-01'),[]);
});
test('catalog and latest agree on every permanent record; stored input validates',async()=>{
  const load=async name=>JSON.parse(await readFile('theater-data/'+name+'.json','utf8'));
  const data=validate(await load('latest'));const catalog=await load('theaters-master');
  assert.deepEqual(data.theaters.map(({schedule,weather,...fixed})=>fixed),catalog);
  assert.throws(()=>validate({...data,theaters:[data.theaters[0],data.theaters[0]]}));
});


test('movie metadata survives deduplication, prior same-day enrichment and offline archives',async()=>{
  const {uniqueRows,movieDetail,evidencedFields,yongbongsanMetadata,jangheungShows}=await import('../scripts/schedules.mjs');
  const url='https://cinecar.com/now-showing/42', poster='https://example.org/film.jpg';
  const movie={'@type':'Movie',url,name:row.title,image:{url:poster},duration:'PT1H48M',contentRating:'15세'};
  const html=value=>'<script type="application/ld+json">'+JSON.stringify(value)+'</script>';
  const fields={rating:'15세이상관람가',runtime:108,posterUrl:poster};
  const event={'@type':'ScreeningEvent',startDate:day+'T'+row.time+':00+09:00',workPresented:movie};
  assert.deepEqual(extractEvents(html(event),day),[{...row,...fields}]);
  assert.deepEqual(extractEvents(html({'@graph':[{...movie,'@id':'#film'},{...event,workPresented:{'@id':'#film'}}]}),day),[{...row,...fields}]);
  assert.deepEqual(uniqueRows([row,{...row,...fields}]),[{...row,...fields}]);
  assert.deepEqual(uniqueRows([row],[{...row,...fields}]),[{...row,...fields}]);
  assert.deepEqual(uniqueRows([{...row,title:'다른 영화'}],[{...row,...fields}])[0].runtime,null);
  assert.deepEqual(movieDetail(html(movie),'다른 영화',url),{});
  const detail=await yongbongsanMetadata([row],'<a href="/now-showing/42">'+row.title+'</a>',async()=>html(movie));
  assert.deepEqual(detail,[{...row,...fields,metadataSource:url}]);
  const failed=await yongbongsanMetadata([row],'<a href="/now-showing/42">'+row.title+'</a>',async()=>{throw Error('offline');});
  assert.deepEqual(failed,[row]);
  const candidate={...row,evidence:'2026-11-30 '+row.title+' '+row.time+' 12세 89분',rating:'15세',runtime:90,posterUrl:poster};
  assert.deepEqual(evidencedFields(candidate),{...row,rating:null,runtime:null,posterUrl:null});
  const table='<table><caption>영화</caption><tr><td>11.30(월)-12.06(일)</td><td>pm7:30</td></tr></table>';
  const note={from:'2026-11-30',through:'2026-12-06'};
  assert.deepEqual(jangheungShows(table,day,note),[{title:'영화',time:'19:30'}]);
  assert.deepEqual(jangheungShows(table,'2027-11-30',note),[]);
  const data=JSON.parse(await readFile('theater-data/latest.json','utf8'));
  for(const invalid of [{runtime:-10},{posterUrl:'javascript:alert(1)'},{rating:'unknown'}]){
    const bad=structuredClone(data),t=bad.theaters.find(t=>t.operation==='open');
    t.schedule={...venue.schedule,shows:[{...row,...fields,...invalid}]};
    assert.throws(()=>validate(bad));
  }
});
