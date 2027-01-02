import {test} from 'node:test';
import {createServer} from 'node:http';
import {publicImageType} from '../scripts/build-sitemap.mjs';
import {buildInvitations} from '../scripts/build-invitations.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {currentSchedule,koreaDay,matches,eveningSlots,activeWeather,visitInfo,weekDays,matchingProgram,filmSelection,screeningSource} from '../model.mjs';
import {comparisonRows} from '../table-view.mjs';
import {gwangjuShows,yongbongsanShows,extractEvents,acceptsEvidence} from '../scripts/schedules.mjs';
import {cycle,weatherFrom,grid} from '../scripts/weather.mjs';
import {validate} from '../scripts/validate.mjs';
import {details} from '../detail-view.mjs';
import {straightMeters,weeklyHours,roadRoute} from '../scripts/refresh-drive-thru.mjs';
import {routePoints} from '../drive-thru.mjs';
import {card,theaterPath} from '../detail-format.mjs';
import {additionalShows,districtTheater,kobisLookup,kobisSchedule,kobisSchedulePage} from '../scripts/kobis.mjs';
import {operatorProgram,jejuImageShows} from '../scripts/operator-schedules.mjs';
import {autoRefreshGuard} from '../scripts/refresh-guard.mjs';
const day='2026-11-30', row={title:'폭설',time:'19:20'};
const venue={id:'one',name:'광주 극장',region:'호남',city:'광주',address:'북구',operation:'open',suv:'conditional',booking:'both',food:'yes',schedule:{date:day,status:'confirmed',checkedAt:day+'T09:00:00+09:00',source:'https://example.org/',shows:[row]}};
test('drive-thru ranks by driving time, handles dated closures and identifies store-only hours',()=>{
  const rows=[
    {store_time_week_str:'THU',store_time_day:'31',store_opentime:'0700-2300',store_time_hlytag:'1'},
    {store_time_week_str:'FRI',store_time_day:'01',store_time_hlytag:'4'}
  ];
  const dtHours=weeklyHours(rows,'2026-12-31');
  assert.deepEqual(dtHours,{'2026-12-31':'07:00~23:00','2027-01-01':'휴점'});
  const coffee={key:'starbucks-1',name:'가까운 카페',seconds:350,roadMeters:4400,airMeters:1200,dtHours,hoursCheckedOn:'2026-12-31'};
  const burger={key:'mcdonalds-2',name:'빠른 지점',seconds:210,roadMeters:3200,airMeters:1700,hours:'24시간'};
  const sample={...venue,driveThru:{checkedOn:'2026-12-31',stops:[coffee,burger,{...coffee,key:'starbucks-3',name:'다른 카페',seconds:650},{...coffee,key:'starbucks-4',name:'경로 미확인',seconds:null}]}};
  const render=date=>details(sample,date).match(/<details class="drive-thru">[\s\S]*?<\/details>/)[0];
  const html=render('2026-12-31');
  assert.equal((html.match(/map\.naver\.com\/p\/search/g)||[]).length,3);
  assert(html.indexOf('빠른 지점')<html.indexOf('가까운 카페'));
  assert.match(html,/매장 24시간/);assert.match(html,/DT 07:00~23:00/);
  assert.doesNotMatch(html,/경로 미확인/);
  assert.doesNotMatch(render('2027-01-01'),/가까운 카페/);
  assert.match(render('2027-01-02'),/DT 시간 미확인/);
  assert.doesNotMatch(details({...sample,operation:'closed'}),/class="drive-thru"/);
});
test('drive-thru road geometry follows the store-to-entrance direction and rejects incomplete paths',()=>{
  const geometry='y_`vEifreWh]}MtCjnA',start={lat:35.23085,lon:126.91061},end={lat:35.22525,lon:126.90030};
  const response={code:'Ok',routes:[{geometry,distance:3174.2,duration:306.3}]};
  assert.deepEqual(routePoints(geometry),[start,{lat:35.226,lon:126.913},end]);
  assert.deepEqual(roadRoute(response,start,end),{roadPath:geometry,seconds:306,roadMeters:3174});
  assert.equal(roadRoute(response,end,start),null);
  assert.equal(roadRoute({code:'NoRoute'},start,end),null);
  for(const invalid of [undefined,'','???','%%%%','~~~~~~~','????_'])assert.deepEqual(routePoints(invalid),[]);
});
test('drive-thru snapshot uses unique eligible branches within five kilometers of its destination',async()=>{
  const snapshot=JSON.parse(await readFile('theater-data/drive-thru.json','utf8'));
  assert.match(snapshot.checkedOn,/^\d{4}-\d{2}-\d{2}$/);
  for(const place of Object.values(snapshot.venues)){
    assert.equal(new Set(place.stops.map(s=>s.key)).size,place.stops.length);
    for(const s of place.stops){
      assert.match(s.key,/^(starbucks|mcdonalds)-\d+$/);
      assert(s.name&&s.address&&s.airMeters<=5000&&Math.abs(straightMeters(s,place)-s.airMeters)<=1);
      assert(s.seconds==null?s.roadMeters==null:Number.isFinite(s.seconds)&&s.seconds>=0&&Number.isFinite(s.roadMeters)&&s.roadMeters>=0);
      if(s.roadPath){
        const path=routePoints(s.roadPath);
        assert(path.length>=2 && straightMeters(s,path[0])<=201 && straightMeters(place,path.at(-1))<=201);
      }
      if(s.key.startsWith('starbucks-'))for(const [date,time] of Object.entries(s.dtHours)){
        assert.match(date,/^\d{4}-\d\d-\d\d$/);assert.match(time,/^(휴점|\d\d:[0-5]\d~\d\d:[0-5]\d)$/);
      }
    }
  }
});
test('confirmed invitations have separate previews and survive withdrawal, a new day and a domain change',async()=>{
  const root=path.resolve(tmpdir()),out=await mkdtemp(path.join(root,'cinema-invites-'));
  assert.equal(path.dirname(out),root);
  try{
    const later={...row,time:'21:00'},place={...venue,schedule:{...venue.schedule,shows:[row,later]}};
    const options={theaters:[place],base:new URL('https://example.org/map/'),revision:'test',cover:'https://example.org/cover.jpg',today:day,out};
    const pages=await buildInvitations(options);
    assert.equal(pages.length,2);assert.notEqual(pages[0],pages[1]);
    const html=page=>readFile(path.join(out,page,'index.html'),'utf8');
    assert.match(await html(pages[1]),/<meta property="og:title" content="[^"]*21:00 폭설/);
    assert.doesNotMatch(await html(pages[1]),/19:20/);
    place.schedule.shows=[later];
    await buildInvitations(options);
    assert.match(await html(pages[0]),/현재 편성에서 이 회차를 확인할 수 없습니다/);
    assert.match(await html(pages[1]),/공개 시간표 확인/);
    await buildInvitations({...options,today:'2026-12-01',base:new URL('https://cinema.example/')});
    const old=await html(pages[0]);
    assert.match(old,/지난 관람 일정/);assert.match(old,/og:url" content="https:\/\/cinema\.example\/theaters\/one/);
    assert.match(old,/date=2026-11-30&amp;film=/);
  } finally {await rm(out,{recursive:true,force:true});}
});
test('an invitation pins one start even when the same movie plays again or its original showing is removed',()=>{
  const now=new Date(day+'T20:15:00+09:00');
  const start={...row,runtime:90},later={...row,time:'21:00'};
  const program={title:row.title,shows:[start,later],next:later,invitation:{time:start.time,title:start.title,show:start}};
  assert.equal(filmSelection(program,day,now).row,start);
  assert.equal(filmSelection(program,day,now).status,'상영 중');
  assert.equal(filmSelection(program,day,new Date(day+'T20:50:00+09:00')).status,'상영 종료');
  delete program.invitation.show;
  assert.equal(filmSelection(program,day,now).status,'확인된 회차 없음');
  assert.equal(filmSelection(program,day,now).time,'19:20');
  assert.equal(new URL(theaterPath('one',day,day,row.title,'19:20'),'https://example.org').searchParams.get('time'),'19:20');
});
test('two simultaneous films share the next start in list, compact detail and timeline',()=>{
  const now=new Date(day+'T19:19:59+09:00');
  const theaters={...venue,schedule:{...venue.schedule,shows:[row,{...row,title:'슬픈열대'},{...row,time:'21:00'}]}};
  const status=visitInfo(theaters,now,day);
  assert.match(card(theaters,status,day),/2편 동시 상영/);
  const html=details(theaters,day,{now});
  assert.match(html,/aria-label="동시 상영작".*폭설.*슬픈열대/s);
  assert.equal((html.match(/class="upcoming"/g)||[]).length,2);
});
test('the source distinction follows the individual start and accepts spacing in a corroborated title',()=>{
  const now=new Date(day+'T21:10:00+09:00'),added={time:'22:00',title:'완벽한 집'};
  const operator={...venue.schedule,shows:[{time:'20:00',title:'슬픈열대'}]};
  const schedule={...venue.schedule,operator,kobis:{status:'listed',shows:[{time:'20:00',title:'슬픈 열대'},added]},shows:[...operator.shows,added]};
  assert.equal(screeningSource(schedule,operator.shows[0]),'');
  assert.equal(screeningSource(schedule,added),'영진위 편성 · 극장 공지 미기재');
  const legacy={source:'https://www.kobis.or.kr/kobis/business/mast/thea/findTheaterSchedule.do?theaCd=002294',shows:[added]};
  assert.equal(screeningSource(legacy,added),'영진위 편성');
  assert.equal(screeningSource({...legacy,source:'https://www.kobis.or.kr/film-details'},added),'');
  const theater={...venue,schedule},info=visitInfo(theater,now,day);
  assert.match(card(theater,info,day),/영진위 편성 · 극장 공지 미기재/);
  const panel=details(theater,day,{now});
  const ticketed={...theater,bookingUrl:'https://booking.naver.com/booking/12/bizes/12345'};
  const comparison=comparisonRows([ticketed],new Map([[ticketed.id,info]]),day,'status',new URLSearchParams({q:'광주 완벽한 집',remaining:'on'}),now);
  assert.match(comparison,/>회차 확인<\/a>/);
  assert.match(panel,/22:00 완벽한 집 회차 공유/);
  const early=details(theater,day,{now:new Date(day+'T19:30:00+09:00')});
  assert.match(early,/<ul class="compact-program"[^>]*>[\s\S]*?<time>22:00<\/time><span class="teaser-film"><span>완벽한 집<\/span><small class="screening-source">영진위 편성 · 극장 공지 미기재<\/small>/);
  const clear=details({...theater,weather:{date:day,issuedAt:day+'T07:00:00+09:00',hours:[{at:day+'T19:00',temp:8,pop:0,condition:'clear'}]}},day,{now});
  assert.match(clear,/class="weather-icon" role="img" aria-label="맑음"/);
  assert.match(panel.split('class="week-program"')[1],/<time>22:00<\/time> 완벽한 집<small class="screening-source">영진위 편성 · 극장 공지 미기재<\/small>/);
  assert.equal(theaterPath('one',day,day,'','',true),'./theaters/one/week/?date='+day);
  assert.equal(theaterPath('one',day,day),'./theaters/one/');
});
test('social preview accepts a JPEG served as jpg and rejects an HTML error served as an image',async()=>{
  const server=createServer((req,res)=>{
    if(req.url==='/poster'){res.writeHead(200,{'content-type':'jpg'});res.end(Buffer.from('ffd8ffe000104a4649460001010000010001','hex'));}
    else {res.writeHead(200,{'content-type':'image/jpeg'});res.end('<html>not an image</html>');}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const origin='http://127.0.0.1:'+server.address().port;
    assert.equal(await publicImageType(origin+'/poster'),'image/jpeg');
    assert.equal(await publicImageType(origin+'/error'),null);
  } finally {await new Promise(resolve=>server.close(resolve));}
});
test('KOBIS district lookup requires one exact name, and keeps unrelated cinemas separate',async()=>{
  const url=kobisSchedulePage+'?wideareaCd=0105011&basareaCd=010601116';
  const form={html:'$.post("/kobis/business/mast/thea/findTheaCdList.do?CSRFToken=sample")',headers:new Headers()};
  async function lookup(list) {
    return districtTheater(url,['오시리아 자동차야외극장'],async(href,request)=>{
      if(!request){assert.equal(href,url);return form;}
      assert.deepEqual(Object.fromEntries(request.body),{sWideareaCd:'0105011',sBasareaCd:'010601116'});
      return {html:JSON.stringify({theaCdList:list})};
    });
  }
  const name={cd:'123456',cdNm:'오시리아자동차야외극장'};
  assert.equal(await lookup([{cd:'999999',cdNm:'롯데시네마 동부산(아울렛)'}]),null);
  assert.equal(await lookup([name]),url+'&theaCd=123456');
  assert.equal(await lookup([name,{...name,cd:'654321'}]),null);
  await assert.rejects(lookup([{cd:'123',cdNm:'오시리아'}]));
});
test('KOBIS adds missing movies and consistent sessions, while operator changes take priority',()=>{
  const operator=[{title:'슬픈열대',time:'19:30'},{title:'폭설',time:'20:00'}];
  const reported=[{title:'슬픈 열대',time:'19:30'},{title:'슬픈 열대',time:'22:20'},
    {title:'폭설',time:'19:45'},{title:'완벽한 집',time:'22:00'}];
  assert.deepEqual(additionalShows(operator,reported),[{title:'슬픈열대',time:'22:20'},reported[3]]);
});
test('KOBIS drive-in schedule binds the selected venue and business day, and uses the listed film code',async()=>{
  const url=kobisSchedulePage+'?theaCd=002294';
  const form={html:'var theaCd = "002294"; $.post("/kobis/business/mast/thea/findSchedule.do?CSRFToken=sample",',
    headers:new Headers({'set-cookie':'JSESSIONID=sample; Path=/; HttpOnly'})};
  const load=async (href,request)=>{
    if(!request){assert.equal(href,url);return form;}
    assert.equal(href,'https://www.kobis.or.kr/kobis/business/mast/thea/findSchedule.do?CSRFToken=sample');
    assert.equal(request.method,'POST');assert.equal(request.headers.Cookie,'JSESSIONID=sample');
    assert.deepEqual(Object.fromEntries(request.body),{theaCd:'002294',showDt:'20261130'});
    return {html:JSON.stringify({theater:[{}],schedule:[{movieNm:'폭설(디지털)',movieCd:'20247221',showTm:'1930,2130'}]})};
  };
  const result=await kobisSchedule(url,day,load);
  assert.deepEqual(result.program.shows.map(s=>[s.title,s.time,s.kobisMovieCode]),[['폭설','19:30','20247221'],['폭설','21:30','20247221']]);
  assert(!result.html.includes('sample'));
  const lookup=kobisLookup(async href=>{assert.match(href,/movieCd=20247221$/);return '<dt>상영시간</dt><dd>88분</dd>';});
  assert.equal((await lookup(result.program.shows[0])).runtime,88);
  await assert.rejects(kobisSchedule(url,day,async()=>({...form,html:form.html.replace('002294','000001')})),/Missing KOBIS theater/);
  const empty=await kobisSchedule(url,day,async(href,request)=>request?{html:'{"theater":[{}],"schedule":[]}'}:form);
  assert.deepEqual(empty.program.shows,[]);
});
test('remaining screenings expire at their Korean start time while the full day remains searchable',()=>{
  const last=venue.schedule.shows.map(row=>row.time).sort().at(-1);
  const start=new Date(day+'T'+last+':00+09:00');
  assert(matches(venue,{remaining:'on'},day,new Date(start.getTime()-1000)));
  assert(!matches(venue,{remaining:'on'},day,start));
  assert(matches(venue,{tonight:'on'},day,start));
});
test('movie search cards and remaining-start filters follow the queried movie',()=>{
  const theater={...venue,schedule:{...venue.schedule,shows:[row,{title:'슬픈 열대',time:'20:00'}]}};
  const now=new Date(day+'T19:30:00+09:00'),schedule=currentSchedule(theater,day);
  const program=matchingProgram(theater,'폭설',schedule,now,day);
  assert.match(card(theater,visitInfo(theater,now,day),'',program),/폭설 · 남은 회차 없음/);
  assert(!matches(theater,{q:'폭설',remaining:'on'},day,now));
  assert(matches(theater,{q:'슬픈열대',remaining:'on'},day,now));
  assert.equal(matchingProgram(theater,'광주',schedule,now,day),null);
  assert.equal(matchingProgram(theater,'광주 슬픈열대',schedule,now,day).next.time,'20:00');
  assert(matches(theater,{q:'슬픈 열대 광주',remaining:'on'},day,now));
  assert(!matches(theater,{q:'폭설 슬픈열대',remaining:'on'},day,now));
  assert(!matches(theater,{q:'광주 폭설',remaining:'on'},day,now));
  const repeated={...theater,schedule:{...schedule,shows:[...schedule.shows,{...row,time:'21:00'}]}};
  const allMatches=matchingProgram(repeated,'폭설',repeated.schedule,now,day);
  const panel=details(repeated,day,{now,program:allMatches});
  assert.equal((panel.match(/class="query-film"/g)||[]).length,2);
  assert.equal((panel.match(/data-matched-show/g)||[]).length,1);
  const filtered=comparisonRows([repeated],new Map([[repeated.id,visitInfo(repeated,now,day)]]),day,'status','?q=폭설&remaining=on',now);
  const [primary,full]=filtered.split('<details class="all-shows">');
  assert.match(primary,/21:00/);assert.doesNotMatch(primary,/19:20|20:00|슬픈 열대/);
  assert.match(full,/전체 3회 보기/);assert.match(full,/19:20/);assert.match(full,/슬픈 열대/);
});
test('an explicitly shared movie can have the same name as the city without including its sequel',()=>{
  const now=new Date(day+'T18:00:00+09:00');
  const schedule={...venue.schedule,shows:[{title:'광주',time:'20:10'},{title:'광주 이야기',time:'20:20'}]};
  assert.equal(matchingProgram(venue,'광주',schedule,now,day),null);
  assert.deepEqual(matchingProgram(venue,'광주',schedule,now,day,true).shows,[schedule.shows[0]]);
});

test('shared movie titles retain URL punctuation through the final valid calendar day',()=>{
  const title='폭설 & 파도 + ? #2/후편';
  const path=theaterPath(venue.id,'2027-01-04','2026-12-29',title),url=new URL(path,'https://example.org/map/');
  assert.equal(url.pathname,'/map/theaters/one/week/');
  assert.equal(url.searchParams.get('date'),'2027-01-04');assert.equal(url.searchParams.get('film'),title);
  assert.equal(theaterPath(venue.id,'2026-12-29','2026-12-29'),'./theaters/one/');
  assert.equal(theaterPath(venue.id,'2027-01-05','2026-12-29',title),'./theaters/one/');
});

test('a started film with no runtime keeps an unknown end time beside a finished screening',()=>{
  const t={...venue,schedule:{...venue.schedule,shows:[{title:'단편',time:'19:20',runtime:5},{title:'장편',time:'19:22'}]}};
  const html=details(t,day,{now:new Date(day+'T19:25:00+09:00')});
  assert.equal((html.match(/class="session-state">상영 종료/g)||[]).length,1);
  assert.equal((html.match(/class="session-state">시작됨/g)||[]).length,1);
});

test('a place search keeps all remaining titles in chronological order even when a film shares its name',()=>{
  const t={...venue,schedule:{...venue.schedule,shows:[{title:'야간',time:'21:00'},{title:'광주',time:'19:20'},{title:'다른 영화',time:'20:00'}]}};
  const now=new Date(day+'T19:20:00+09:00');
  const html=comparisonRows([t],new Map([[t.id,visitInfo(t,now,day)]]),day,'status','?q=광주&remaining=on',now);
  const primary=html.split('<details class="all-shows">')[0].split('<ol class="compare-program">')[1];
  assert.match(primary,/20:00[\s\S]*다른 영화[\s\S]*21:00[\s\S]*야간/);assert.doesNotMatch(primary,/19:20/);
});

test('weekly schedules use only the requested KST date across month and year boundaries',async()=>{
  assert.deepEqual(weekDays('2026-12-29'),['2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03','2027-01-04']);
  const date='2026-12-01',future={...venue,upcomingSchedules:[{...venue.schedule,date,shows:[{time:'19:05',title:'화요일 영화'}]}]};
  const info=visitInfo(future,new Date(day+'T23:30:00+09:00'),date);
  assert.equal(info.status,'상영 예정');assert.equal(info.next.title,'화요일 영화');
  assert(matches(future,{q:'화요일',tonight:true},date));assert(!matches(future,{q:'폭설'},date));
  assert.equal(currentSchedule(future,'2026-12-02').shows.length,0);
  assert.equal(currentSchedule(venue,date).shows.length,0);
  assert.equal((await operatorProgram({id:'pyeongtaek'},'{}',date,null,null,{future:true})).reason,'noDatedProgram');
});
test('comparison prioritizes verified shows, expires at midnight and preserves venue links and filter conditions',()=>{
  const posted={...venue,id:'backup',name:'가극장',schedule:{date:day,status:'unavailable',shows:[],listedShows:[{title:'날짜 없는 영화',time:'22:22'}]}};
  const active={...venue,bookingUrl:'https://booking.naver.com/booking/12/bizes/123',weather:{date:day,hours:[{at:day+'T19:00',temp:0,pop:0,precip:null}]}};
  const make=(date,sort)=>comparisonRows([posted,active],new Map([posted,active].map(t=>[t.id,visitInfo(t,new Date(date+'T19:00:00+09:00'),date)])),date,sort,'?view=table&region=호남');
  const today=make(day,'status');
  assert.match(today,/^<tr role="row" data-venue="one">/);
  assert.match(make(day,'name'),/^<tr role="row" data-venue="backup">/);
  assert.match(today,/19:20/);assert.match(today,/예매하기/);assert.match(today,/강수확률 최대 0%/);
  assert.match(today,/region=[^"]+&amp;venue=one/);assert.doesNotMatch(today,/22:22|view=table/);
  const expired=make('2026-12-01','status');assert.doesNotMatch(expired,/19:20|강수확률 최대/);assert.match(expired,/극장 문의/);
});
test('unverified listings are opt-in, date-specific shows and event venues are discoverable',()=>{
  const unknown={...venue,operation:'unknown',schedule:{date:day,status:'unavailable',shows:[],reason:'noDirectoryMatch'}};
  assert(!matches(unknown,{},day));
  assert(matches(unknown,{unverified:'on'},day));
  assert(!matches(unknown,{unverified:'on',tonight:true},day));
  assert(matches({...unknown,schedule:venue.schedule},{},day));
  assert(matches({...unknown,programMode:'event'},{},day));
  assert.equal(visitInfo(unknown,new Date(day+'T12:00:00+09:00')).status,'영업 미확인');
  const posted={...venue,schedule:{date:day,status:'unavailable',checkedAt:day+'T07:00:00+09:00',source:'https://example.org',reason:'undatedProgram',shows:[],listedShows:[row]}};
  const make=date=>comparisonRows([posted],new Map([[posted.id,visitInfo(posted,new Date(day+'T12:00:00+09:00'),date)]]),date,'status');
  assert.match(make(day),/적용 날짜 미표기[\s\S]*19:20/);
  assert.doesNotMatch(make('2026-12-01'),/19:20/);
  assert(!matches(posted,{tonight:true},day));
});
test('Choi checks screening dates inside the linked ticket product and rejects expired options',async()=>{
  const home='<a href="/product/film/403/category/1/display/2/?icid=main">1회차 20:10 눈동자</a>';
  const product={ '@type':'ProductGroup',name:'1회차  20:10 눈동자',hasVariant:[{additionalProperty:[
    {name:'상영일자선택',value:'6월26일'},{name:'상영시간',value:'20시 10분'}]}]};
  const load=async url=>{assert.equal(url,'https://choicinema.kr/product/film/403/category/1/display/2/');
    return {html:'<p>개봉 : 2026.06.24.</p><script type="application/ld+json">'+JSON.stringify(product)+'</script>'};};
  const run=date=>operatorProgram({id:'choi'},home,date,null,load);
  assert.deepEqual((await run('2026-06-26')).shows,[{title:'눈동자',time:'20:10'}]);
  assert.equal((await run(day)).reason,'noBookingDate');
  assert.equal((await run('2027-06-26')).reason,'noDatedProgram');
  await assert.rejects(operatorProgram({id:'choi'},home,day,null,async()=>{throw Error();}));
});
test('operator feeds isolate venue, weekday and date; undated hours stay outside today’s screenings',async()=>{
  const film={movieCode:'1',bizCode:'00033',movieName:'영화',playDate:'20261130',scheduleList:[{viewTypeList:[
    {movieCode:'1',bizCode:'00033',playDate:'20261130',startTime:'1930'},
    {movieCode:'1',bizCode:'00034',playDate:'20261130',startTime:'2010'},
    {movieCode:'1',bizCode:'00033',playDate:'20261201',startTime:'2220'}
  ]}]};
  const feed=JSON.stringify({code:'200',body:[film]});
  assert.deepEqual((await operatorProgram({id:'osong'},feed,day)).shows.map(s=>s.time),['19:30']);
  assert.deepEqual((await operatorProgram({id:'blumacine'},feed,day)).shows,[]);
  const pt=JSON.stringify({now:[{isVisible:true,status:'현재 상영중',titleKr:'영화',releaseDate:'2026.11.25',showtimes:['23:00'],
    showtimesSchedule:[{days:'월 · 화',times:['21:10']},{days:'금 · 토',times:['23:00']}]}]});
  assert.deepEqual((await operatorProgram({id:'pyeongtaek'},pt,day)).shows.map(s=>s.time),['21:10']);
  const jy=['폭설: 상영중','개봉 2026.11.18.','폭설','월 - 금요일','1회 : PM 07시 40분','토요일','1회 : PM 10시 00분','옛 영화: 상영예정작','월요일','1회 : PM 08시 00분'].join('<br>');
  assert.deepEqual((await operatorProgram({id:'jayuro'},jy,day)).shows.map(s=>s.time),['19:40']);
  const venue={id:'gangneung',scheduleUrl:'http://example.org/html/timetable/'};
  const table='<h4>[ 영화 ]</h4><table><tr><td>11.30(월)-12.1(화)</td><td>pm7:20</td></tr><!-- <tr><td>11.30(월)-12.1(화)</td><td>pm11:00</td></tr> --></table>';
  const load=async()=>({html:'[ 영화 ] 상영중<br>등급<br>전체<br>개봉일<br>2026.11.18'});
  assert.deepEqual((await operatorProgram(venue,table,day,null,load)).shows.map(s=>s.time),['19:20']);
  assert.deepEqual((await operatorProgram(venue,table,'2037-11-30',null,load)).shows,[]);
  const undated=await operatorProgram({id:'pocheon'},'<p>1회 7:50 (pm)<br>폭설</p>',day);
  assert.deepEqual(undated,{listedShows:[{time:'19:50',title:'폭설'}]});
});
test('Jayuro operator only confirms future screenings inside a printed date range including year rollover',async()=>{
  const film=(heading,title)=>[heading,'개봉 2026.12.30.','소개',title,
    '30일 수요일','1회 : PM 07시 30분','2회 : PM 09시 40분',
    '31일(목) - 1월 3일','1회 : PM 06시 40분','2회 : PM 09시 40분'].join('<br>');
  const first='신병 더무비 군병원에 귀신이 산다',second='실연당한 사람들을 위한 일곱시 조찬모임';
  const html=film(first+':<br>상영중',first)+'<br>'+
    film('실연당한 사람들을 위한 일곱시<br>조찬모임: 상영중','실연당한 사람들을 위한<br>일곱시 조찬모임')+
    '<br>고딩형사: 상영예정작<br>개봉 2027.01.13.<br>고딩형사<br>1월 13일 - 1월 16일<br>1회 : PM 08시 00분';
  const run=(date,future=true,source=html)=>operatorProgram({id:'jayuro'},source,date,null,null,{future});
  const expected=[first,second].flatMap(title=>['18:40','21:40'].map(time=>({title,time,releaseDate:'2026-12-30'})));
  for(const date of ['2026-12-31','2027-01-01','2027-01-02','2027-01-03']){
    assert.deepEqual((await run(date)).shows,expected);
    assert.deepEqual((await run(date,false)).shows,expected);
  }
  for(const date of ['2026-12-30','2027-01-04','2027-01-13','2032-01-03'])
    assert.deepEqual(await run(date),{reason:'noDatedProgram'});
  assert.deepEqual(await run('2027-01-03',true,html.replaceAll('31일(목)','31일(금)')),{reason:'noDatedProgram'});
  const recurring='폭설: 상영중<br>개봉 2026.11.18.<br>폭설<br>월 - 금요일<br>1회 : PM 07시 40분';
  assert.deepEqual(await run('2026-11-30',true,recurring),{reason:'noDatedProgram'});
  assert.equal((await run('2026-11-30',false,recurring)).shows[0].time,'19:40');
});
test('operator OCR requires the printed KST date, numbered row, time and corroborated movie title',()=>{
  const line=(n,text,x,y)=>['5','1',n,'1','1','1',x,y,30,20,95,text].join('\t');
  const tsv=[line(1,"2026'11월.30일.(월)상영시간표",100,10),line(2,'상영시작',150,100),line(3,'영화',400,100),
    line(4,'1회',40,150),line(5,'저녁7시30분',120,150),line(6,'폭설',400,150)].join('\n');
  const titles=new Map([['폭설','폭설']]);
  assert.deepEqual(jejuImageShows(tsv,day,titles),[{time:'19:30',title:'폭설'}]);
  assert.deepEqual(jejuImageShows(tsv,'2026-12-01',titles),[]);
  assert.deepEqual(jejuImageShows(tsv,day,new Map()),[]);
  assert.deepEqual(jejuImageShows(tsv.replace('1회','2회'),day,titles),[]);
});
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
  assert.deepEqual(currentSchedule(venue,after).shows,[]);assert(!details(venue,after,{now:new Date('2026-11-30T15:00:00Z')}).includes('19:20'));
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
    // These closed venues still appear as active in the municipal permit export.
    const retiredPermits=new Set(['5600000/CDFF4220002014000001','6520000/CDFF4220002003000001']);
    assert(!catalog.some(t=>['gwangneung','cinemed'].includes(t.id)||
      t.licenseRecords.some(r=>retiredPermits.has(r.district+'/'+r.id))),'retired venue in the public catalog');
  assert.deepEqual(data.theaters.map(({schedule,upcomingSchedules,weather,...fixed})=>fixed),catalog);
    assert(catalog.every(t=>t.operationStatus!=='closed'&&(t.kobisUrl||t.scheduleUrl?.startsWith(kobisSchedulePage+'?'))));
    const archive=await load('archive/'+koreaDay(new Date(data.updatedAt)));
    assert.deepEqual(archive,data);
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

test('scoped Dec 17–22 review separates the uncorroborated show from confirmed listings',()=>{
  const date='2026-12-19', suspect={title:'스틸레이',time:'17:00'}, other={title:'다른 영화',time:'19:20'};
  const schedule={...venue.schedule,date,shows:[suspect,other],
    kobis:{status:'listed',shows:[{...suspect,kobisMovieCode:'20265383'}]},
    operator:{date,status:'unavailable',shows:[]}};
  const t={...venue,id:'jeju',schedule};
  const reviewed=currentSchedule(t,date);
  assert.equal(reviewed.status,'confirmed');
  assert.deepEqual(reviewed.shows,[other]);
  assert.deepEqual(reviewed.pendingShows,[suspect]);
  assert.deepEqual(schedule.shows,[suspect,other]);
  const now=new Date('2026-12-19T06:00:00Z');
  assert.deepEqual(visitInfo(t,now,date).next,other);
  const html=comparisonRows([t],new Map([[t.id,visitInfo(t,now,date)]]),date,'name','',now);
  assert.match(html,/스틸레이.*확인 필요 · 극장 시간표 미확인/);
  assert.match(html,/19:20.*다른 영화/);
  const detail=details(t,date,{now});
  assert.match(detail,/스틸레이.*확인 필요 · 극장 시간표 미확인/);
  assert.doesNotMatch(detail,/data-share-film="스틸레이"/);
  const only=currentSchedule({...t,schedule:{...schedule,shows:[suspect]}}, date);
  assert.equal(only.status,'unavailable');
  assert.deepEqual(only.shows,[]);
  assert.deepEqual(only.pendingShows,[suspect]);
  assert.equal(currentSchedule({...t,schedule:only},date).pendingShows[0],suspect);
  assert.deepEqual(currentSchedule({...t,id:'other'},date).shows,schedule.shows);
  assert.deepEqual(currentSchedule({...t,schedule:{...schedule,date:'2026-12-23'}},'2026-12-23').shows,schedule.shows);
  assert.deepEqual(currentSchedule({...t,schedule:{...schedule,operator:{date,status:'confirmed',shows:[suspect]}}},date).shows,schedule.shows);
});

test('delayed schedule and push refreshes keep a snapshot that was manually confirmed today',()=>{
  const now=new Date('2026-12-22T02:57:17Z'),updatedAt='2026-12-21T22:24:21Z';
  const manual='김동기 <kdkdongki1997@gmail.com>',bot='github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>';
  assert.deepEqual(autoRefreshGuard('schedule',now,updatedAt,manual),{skip:true,author:manual});
  assert.equal(autoRefreshGuard('push',now,updatedAt,manual).skip,true);
  assert.equal(autoRefreshGuard('workflow_dispatch',now,updatedAt,manual).skip,false);
  assert.equal(autoRefreshGuard(undefined,now,updatedAt,manual).skip,false);
  assert.equal(autoRefreshGuard('schedule',now,updatedAt,bot).skip,false);
  assert.equal(autoRefreshGuard('schedule',now,updatedAt,'').skip,false);
  assert.equal(autoRefreshGuard('schedule',now,updatedAt,undefined).skip,false);
  assert.equal(autoRefreshGuard('schedule',new Date('2026-12-22T22:00:00Z'),updatedAt,manual).skip,false);
  assert.equal(autoRefreshGuard('schedule',now,'not-a-date',manual).skip,false);
});
