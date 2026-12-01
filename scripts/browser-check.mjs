import assert from 'node:assert/strict';
import {currentSchedule,koreaDay} from '../model.mjs';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
const require=createRequire(import.meta.url);
const {chromium}=process.env.PLAYWRIGHT_MODULE ? require(process.env.PLAYWRIGHT_MODULE) : require(require.resolve('playwright',{paths:[process.cwd(),join(homedir(),'.100x')]}));
const port=process.env.QA_PORT||'4184',addr='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['scripts/serve.mjs'],{env:{...process.env,PORT:port},stdio:'inherit',windowsHide:true});
let browser;
try {
  for(let i=0;i<60;i++){try{if((await fetch(addr)).ok)break;}catch{}await pause(250);}
  browser=await chromium.launch({args:['--mute-audio'],...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
  const out=process.env.SCREENSHOTS_DIR||'.100x/shots';await mkdir(out,{recursive:true});
  const scraper=await browser.newPage({userAgent:'kakaotalk-scrap/1.0'});
  const snapshot=await (await scraper.request.get(addr+'/theater-data/latest.json')).json();
  const day=koreaDay();
  for(const t of [null,...snapshot.theaters]){
    const path=t?'/theaters/'+t.id+'/':'/';
    const html=await (await scraper.request.get(addr+path)).text();
    const tags=await scraper.evaluate(html=>{
      const doc=new DOMParser().parseFromString(html,'text/html');
      return Object.fromEntries([...doc.head.querySelectorAll('meta[property],meta[name]')].map(el=>[el.getAttribute('property')||el.name,el.content]));
    },html);
    for(const key of ['title','description','image']){
      assert.ok(tags['og:'+key],path+' '+key);assert.equal(tags['og:'+key],tags['twitter:'+key]);
    }
    assert.equal(tags['twitter:card'],'summary_large_image');
    if(t){
      assert(tags['og:url'].endsWith(path));assert(tags['og:title'].includes(t.name));
      assert(tags['og:description'].includes(t.address));
      const shows=currentSchedule(t,day).shows;
      assert.equal(tags['og:description'].includes('[오늘 상영]'),shows.length>0);
      if(shows.length)assert.match(tags['og:description'],/^\d{2}\/\d{2} 편성 기준 · 다른 날짜는 링크에서 확인/);
      assert(shows.every(r=>tags['og:description'].includes(r.time+' '+r.title)));
      assert(tags['og:image'].endsWith('/assets/share-cover.jpg')||shows.some(r=>r.posterUrl===tags['og:image']));
    }
  }
  await scraper.goto(addr+'/theaters/gwangju/week/?date=2026-12-06');
  assert((await scraper.locator('meta[property="og:url"]').getAttribute('content')).endsWith('/theaters/gwangju/week/'));
  assert.match(await scraper.locator('meta[property="og:title"]').getAttribute('content'),/주간 상영시간표/);
  assert.doesNotMatch(await scraper.locator('meta[property="og:description"]').getAttribute('content'),/오늘 상영|\d{2}:\d{2}/);
  for(const route of snapshot.sharePages.slice(0,3)){
    await scraper.goto(new URL(route,addr).href);
    const anchor=new URL(await scraper.locator('[data-fixed-screening]').getAttribute('href'),scraper.url());
    const title=await scraper.locator('meta[property="og:title"]').getAttribute('content');
    assert(title.includes(anchor.searchParams.get('time'))&&title.includes(anchor.searchParams.get('film')));
    assert(new URL(await scraper.locator('meta[property="og:url"]').getAttribute('content')).pathname.endsWith(route.slice(1)));
    const reader=await browser.newPage();
    await reader.goto(scraper.url()+'?film=다른값&time=00:01');await reader.waitForURL(url=>url.searchParams.has('venue'));
    for(const key of ['date','time','film','venue'])assert.equal(new URL(reader.url()).searchParams.get(key),anchor.searchParams.get(key));
    await reader.close();
  }
  await scraper.goto(addr+'/theaters/gwangju/');assert.equal(new URL(scraper.url()).pathname,'/theaters/gwangju/');
  assert(await scraper.locator('h1').isVisible());await scraper.close();
  // Exercise the ordering of the production SDK without using the Naver account in CI.
  const sdkPage = await browser.newPage();
  await sdkPage.route('**/runtime-config.mjs*', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const naverKey="test-client";'
  }));
  let online=false;
  const attempts=new Map();
  const nearbyFixture=t=>({checkedOn:day,stops:[{key:'mcdonalds-1',name:'테스트DT',lat:t.lat+.007,lon:t.lon+.01,
    roadPath:'y_`vEifreWh]}MtCjnA',seconds:305,roadMeters:3200,airMeters:1800,hours:'24시간'}]});
  await sdkPage.route(/\/(?:coast\.json|korea-atlas\.json|latest\.json)(?:\?|$)/,route=>{
    const name=new URL(route.request().url()).pathname.split('/').pop();
    attempts.set(name,(attempts.get(name)||0)+1);
    if(online&&name==='latest.json'){
      const data=structuredClone(snapshot),venue=data.theaters.find(t=>t.id==='gwangju');
      venue.driveThru=nearbyFixture(venue);return route.fulfill({json:data});
    }
    return online?route.continue():route.abort();
  });
  await sdkPage.route('https://oapi.map.naver.com/**', route => !online?route.abort():route.fulfill({
    contentType: 'text/javascript',
    body: `window.initCinemaNaverMap();
      class LatLng {constructor(y,x){this.y=y;this.x=x;} lat(){return this.y;} lng(){return this.x;}}
      class Point {constructor(x,y){this.x=x;this.y=y;}}
      class TestMap {
        constructor(host,options){
          this.host=host;this.updateBy(options.center,options.zoom);
          window.releaseTile=partial=>{
            const image=new Image(256,256);image.dataset.tile=partial?'edge':'full';
            image.style.cssText=partial?'position:absolute;left:calc(100% - 20px);top:0':'position:absolute;inset:0;width:100%;height:100%';
            host.append(image);
            image.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="green"/></svg>');
          };
        }
        updateBy(center,zoom){this.center=center;this.zoom=zoom;window.cameraTarget=[center.lat(),center.lng(),zoom];}
        getCenter(){return this.center;} getZoom(){return this.zoom;} getMinZoom(){return 5;}
        zoomBy(delta,origin,effect){
          const old=this.getProjection(),c=old.fromCoordToOffset(this.center),o=old.fromCoordToOffset(origin),s=2**delta;
          const x=this.host.clientWidth/2+o.x-c.x,y=this.host.clientHeight/2+o.y-c.y;
          this.updateBy(old.fromOffsetToCoord(new Point(o.x+(c.x-o.x)/s,o.y+(c.y-o.y)/s)),this.zoom+delta);
          window.zoomPreview={x,y,effect,finish:()=>{
            this.host.style.transform='';window.mapEvents.zoom_changed();window.mapEvents.bounds_changed();window.mapEvents.idle();
          }};
          if(effect){
            window.mapEvents.zooming();
            const fresh=this.host.querySelector('[data-tile=replacement]');
            if(fresh){
              this.host.querySelectorAll('[data-tile]:not([data-tile=replacement])').forEach(tile=>tile.remove());
              fresh.dataset.tile='full';
            }
            this.host.style.transformOrigin=x+'px '+y+'px';this.host.style.transform='scale(1.25)';
          }else window.zoomPreview.finish();
        }
        panTo(center){this.setCenter(center);window.panned=true;} setCenter(center){this.center=center;} setSize() {} setMapTypeId(type){window.lastMapType=type;}
        getProjection(){const s=2**this.zoom;return {fromCoordToOffset:c=>new Point(c.lng()*s,-c.lat()*s),fromOffsetToCoord:p=>new LatLng(-p.y/s,p.x/s)};}
      }
      window.naver={maps:{Map:TestMap,LatLng,Point,Size:class {},LatLngBounds:class {},MapTypeId:{HYBRID:'hybrid',NORMAL:'normal'},
        Marker:class {setMap() {}},Event:{addListener(target,type,listener){(window.mapEvents??={})[type]=listener;}}}};`
  }));
  await sdkPage.goto(addr+'/?venue=gwangju');
  const retry=sdkPage.locator('#retry-catalog');
  await retry.waitFor();
  await sdkPage.waitForFunction(()=>document.querySelector('#map-background').hidden===false);
  assert(['coast.json','korea-atlas.json','latest.json'].every(name=>attempts.has(name)));
  online=true;await retry.click();
  await sdkPage.waitForFunction(()=>document.querySelector('#detail[open]')&&window.cameraTarget?.[0]<36);
  assert(await sdkPage.locator('#atlasmap').isVisible());
  assert(['coast.json','korea-atlas.json','latest.json'].every(name=>attempts.get(name)>=2));
  await sdkPage.evaluate(()=>window.releaseTile(true));
  await sdkPage.waitForFunction(()=>document.querySelector('[data-tile=edge]')?.naturalWidth===256);
  assert(await sdkPage.locator('#atlasmap').isVisible());
  await sdkPage.evaluate(()=>window.releaseTile());
  await sdkPage.waitForFunction(()=>document.querySelector('#map-label').textContent==='네이버 지도');
  assert.equal(new URL(sdkPage.url()).searchParams.get('venue'),'gwangju');
  await sdkPage.setViewportSize({width:390,height:844});
  await sdkPage.goto(addr);await sdkPage.locator('#sheet-table:enabled').waitFor();
  await sdkPage.locator('#fit').click();
  await sdkPage.locator('#plus').click();await sdkPage.locator('#plus').click();
  await sdkPage.locator('#pins .pin:not(.group)').first().click();
  assert.equal(await sdkPage.locator('#panel').getAttribute('data-sheet'),'peek');
  await sdkPage.evaluate(()=>window.releaseTile());
  await sdkPage.waitForFunction(()=>document.querySelector('#map-label').textContent==='네이버 지도');
  const foldedCamera=await sdkPage.evaluate(()=>window.cameraTarget);
  assert(foldedCamera[2]>=7&&foldedCamera[2]<10,'Folded preview must keep the manually zoomed regional view after native tiles load');
  for(const size of [{width:390,height:824},{width:844,height:390},{width:390,height:844}]){
    await sdkPage.setViewportSize(size);
    await sdkPage.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.equal(await sdkPage.locator('#panel').getAttribute('data-sheet'),'peek');
    assert.deepEqual(await sdkPage.evaluate(()=>window.cameraTarget),foldedCamera,'Resizing a folded map must retain its viewing area');
  }
  await sdkPage.locator('#list-toggle').click();
  await sdkPage.waitForFunction(()=>window.cameraTarget[2]>=11);
  await sdkPage.locator('#minimize-detail').click();await sdkPage.locator('#dismiss-peek').click();
  await sdkPage.waitForFunction(level=>window.cameraTarget[2]===level,foldedCamera[2]);
  await sdkPage.setViewportSize({width:1280,height:720});
  await sdkPage.goto(addr);
  await sdkPage.waitForFunction(()=>typeof window.releaseTile==='function');
  assert(await sdkPage.locator('#atlasmap').isVisible());
  assert.equal(await sdkPage.locator('#navermap').evaluate(el=>getComputedStyle(el).opacity),'0');
  await sdkPage.evaluate(()=>window.releaseTile(true));
  await sdkPage.waitForFunction(()=>document.querySelector('[data-tile=edge]')?.naturalWidth===256);
  await sdkPage.evaluate(()=>window.mapEvents.tilesloaded());
  assert(await sdkPage.locator('#atlasmap').isVisible());
  await sdkPage.evaluate(()=>window.releaseTile());
  await sdkPage.waitForFunction(() => document.querySelector('#map-label').textContent === '네이버 지도');
  await sdkPage.locator('.map-legend summary').click();
  await sdkPage.locator('#map-background').click();assert(await sdkPage.locator('#atlasmap').isVisible());
  assert.equal(await sdkPage.locator('#navermap').evaluate(el=>getComputedStyle(el).opacity),'0');
  await sdkPage.locator('#map-background').click();
  await sdkPage.waitForFunction(()=>document.querySelector('#map-label').textContent==='네이버 지도');
  await sdkPage.locator('.map-legend summary').click();
  assert(await sdkPage.locator('#navermap').isVisible());
  await sdkPage.locator('.card').first().waitFor();
  assert.deepEqual(await sdkPage.evaluate(()=>window.cameraTarget),[37.5665,126.978,10]);
  await sdkPage.locator('#fit').click();
  assert(await sdkPage.evaluate(()=>window.cameraTarget[0]<37 && window.cameraTarget[2]<10));
  await sdkPage.locator('.card[data-id="gwangju"]').click();
  await sdkPage.waitForFunction(()=>{
    const chosen=document.querySelector('.pin.chosen');
    const right=document.querySelector('#panel').getBoundingClientRect().right;
    return window.panned && chosen && Math.abs(parseFloat(chosen.style.left)-(innerWidth+right)/2)<2;
  });
  const selectedPin=sdkPage.locator('.pin.chosen[data-key="gwangju"]');
  const pinPosition=await selectedPin.boundingBox();
  await sdkPage.locator('#detail-day').selectOption({index:1});
  await sdkPage.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const changedDayPosition=await selectedPin.boundingBox();
  assert(changedDayPosition && Math.abs(changedDayPosition.x-pinPosition.x)<2 && Math.abs(changedDayPosition.y-pinPosition.y)<2,'Changing the date keeps the selected venue in view');
  await sdkPage.locator('#detail .drive-thru summary').click();
  await sdkPage.locator('[data-map-stops]').click();
  const shop=sdkPage.getByRole('button',{name:'맥도날드 테스트DT 드라이브 스루 매장 정보'});
  await shop.click();
  const road=sdkPage.locator('#drive-thru-routes [data-active] .road-line');
  await road.waitFor();
  assert.equal((await road.getAttribute('d')).split('L').length,3);
  assert.equal(await sdkPage.locator('#stop-name').innerText(),'맥도날드 테스트DT');
  assert.match(await sdkPage.locator('#stop-card').innerText(),/극장까지 차로 약 5분/);
  await sdkPage.keyboard.press('Escape');
  assert(await shop.evaluate(el=>el===document.activeElement));
  for(const [marker,wheelType] of [[shop,'mousewheel'],[selectedPin,'wheel']]){
    await marker.hover();
    await sdkPage.evaluate(type=>document.querySelector('#navermap').addEventListener(type,event=>{
      window.pinWheel=[event.clientX,event.clientY,event.deltaY];
    },{once:true}),wheelType);
    await sdkPage.mouse.wheel(0,-115);
    await sdkPage.waitForFunction(()=>window.pinWheel?.[2]===-115);
    const box=await marker.boundingBox(),coords=await sdkPage.evaluate(()=>{const p=window.pinWheel;delete window.pinWheel;return p;});
    assert(Math.abs(coords[0]-box.x-box.width/2)<2 && Math.abs(coords[1]-box.y-box.height/2)<2);
  }
  await sdkPage.evaluate(async()=>{
    const old=document.querySelector('[data-tile=full]'),replacement=old.cloneNode();
    replacement.dataset.tile='replacement';old.after(replacement);await replacement.decode();
  });
  const beforeZoom=await sdkPage.locator('.dt-anchor').boundingBox();
  await sdkPage.locator('#plus').click();
  await sdkPage.waitForFunction(before=>{
    const {x,y,effect}=window.zoomPreview,actual=document.querySelector('.dt-anchor').getBoundingClientRect();
    const panelRight=document.querySelector('#panel').getBoundingClientRect().right;
    return effect && Math.abs(x-(innerWidth+panelRight)/2)<2 &&
      Math.hypot(actual.x-(x+(before.x-x)*1.25),actual.y-(y+(before.y-y)*1.25))<2;
  },beforeZoom);
  await sdkPage.evaluate(()=>window.zoomPreview.finish());
  await sdkPage.emulateMedia({reducedMotion:'reduce'});
  await sdkPage.locator('#minus').click();
  assert.equal(await sdkPage.evaluate(()=>window.zoomPreview.effect),false);
  await sdkPage.emulateMedia({reducedMotion:'no-preference'});
  await sdkPage.locator('#detail .close').click();
  await sdkPage.locator('#drive-thru-pins').waitFor({state:'hidden'});
  assert.equal(await sdkPage.locator('#drive-thru-routes path').count(),0);
  await sdkPage.locator('#layer').click();assert.equal(await sdkPage.evaluate(()=>window.lastMapType),'hybrid');
  await sdkPage.locator('#layer').click();assert.equal(await sdkPage.evaluate(()=>window.lastMapType),'normal');
  await sdkPage.setViewportSize({width:390,height:844});
  await sdkPage.locator('#sheet-search').click();
  const frameHeight=(await sdkPage.locator('#map-frame').boundingBox()).height;
  const sheetTop=(await sdkPage.locator('#panel').boundingBox()).y;
  assert(frameHeight>=sheetTop&&frameHeight<=sheetTop+17,'Naver tiles use the exposed phone area plus rounded corners');
  await sdkPage.locator('#view-map').click();
  assert((await sdkPage.locator('#map-frame').boundingBox()).height>frameHeight+300);
  await sdkPage.locator('#sheet-search').click();await sdkPage.locator('.card[data-id="gwangju"]').click();
  const touchMap=()=>sdkPage.evaluate(()=>{
    document.querySelector('#navermap').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
    window.mapEvents.tap();window.mapEvents.click();
  });
  await touchMap();
  assert.equal(await sdkPage.locator('#panel').getAttribute('data-sheet'),'peek');
  assert.equal(new URL(sdkPage.url()).searchParams.get('venue'),'gwangju');
  await touchMap();
  assert.equal(await sdkPage.locator('#panel').getAttribute('data-sheet'),'peek');
  await sdkPage.locator('#dismiss-peek').click();
  assert.equal(await sdkPage.locator('#panel').getAttribute('data-sheet'),'compact');
  assert(!new URL(sdkPage.url()).searchParams.has('venue'));
  await sdkPage.evaluate(()=>{document.querySelector('[data-tile=full]').remove();window.mapEvents.idle();});
  await sdkPage.locator('#atlasmap').waitFor({state:'visible',timeout:8000});
  await sdkPage.evaluate(()=>window.releaseTile());
  await sdkPage.waitForFunction(()=>document.querySelector('#map-label').textContent==='네이버 지도');
  await sdkPage.evaluate(() => window.navermap_authFailure());
  await sdkPage.locator('.pin').first().waitFor();
  assert(await sdkPage.locator('#atlasmap').isVisible());
  await sdkPage.close();
  const landscape=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  await landscape.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition:(_,failure)=>failure({code:1})}}));
  await landscape.goto(addr);await landscape.locator('#sheet-table:enabled').waitFor();
  assert((await landscape.locator('#panel').boundingBox()).height<80);
  await landscape.locator('#near').click();await landscape.locator('#choose-region').waitFor();
  await landscape.locator('#fit').click();await landscape.locator('#close-location').click();
  assert(await landscape.locator('#near').evaluate(el=>el===document.activeElement));
  await landscape.locator('#near').click();await landscape.locator('#choose-region').click();
  assert(await landscape.locator('.region-row button').first().evaluate(el=>el===document.activeElement));
  await landscape.reload();await landscape.locator('#sheet-table:enabled').waitFor();
  await landscape.keyboard.press('Tab');assert(await landscape.locator('.skip').evaluate(el=>el===document.activeElement));
  await landscape.keyboard.press('Enter');assert(await landscape.locator('#query').evaluate(el=>el===document.activeElement));
  await landscape.locator('#query').fill('광주');await landscape.locator('#query').press('Enter');
  assert(await landscape.locator('.card[data-id="gwangju"]').evaluate(el=>el===document.activeElement));
  await landscape.keyboard.press('Enter');
  assert.equal(new URL(landscape.url()).searchParams.get('venue'),'gwangju');
  assert.equal(await landscape.locator('#return-label').innerText(),'목록으로');
  await landscape.locator('#minimize-detail').click();assert((await landscape.locator('#panel').boundingBox()).height<80);
  assert(await landscape.locator('#dock-session').isVisible());
  await landscape.setViewportSize({width:280,height:653});await landscape.locator('#list-toggle').click();
  await landscape.locator('#detail .close').click();await landscape.locator('#query').fill('폭설');
  const fitsInput=el=>{
    const c=document.createElement('canvas').getContext('2d'),style=getComputedStyle(el);
    c.font=style.font;
    return c.measureText(el.value||el.placeholder).width<=el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  };
  assert(await landscape.locator('#query').evaluate(fitsInput));
  await landscape.locator('#query-clear').click();assert(await landscape.locator('#query').evaluate(fitsInput));
  await landscape.setViewportSize({width:390,height:844});
  await landscape.locator('#query').fill('광주');
  const background=await landscape.evaluate(()=>{
    const bottom=document.querySelector('#panel').getBoundingClientRect().top;
    for(let y=20;y<bottom;y+=12)for(let x=24;x<innerWidth-100;x+=18){
      if(document.elementFromPoint(x,y)?.closest('#atlasmap'))return {x,y};
    }
    throw Error('Expected an uncovered map surface');
  });
  await landscape.mouse.move(background.x,background.y);await landscape.mouse.down();
  await landscape.mouse.move(background.x+60,background.y,{steps:6});await landscape.mouse.up();
  assert.equal(await landscape.locator('#panel').getAttribute('data-sheet'),'expanded');
  await landscape.touchscreen.tap(background.x,background.y);
  assert.equal(await landscape.locator('#panel').getAttribute('data-sheet'),'compact');
  await landscape.locator('#sheet-search').tap();await landscape.locator('#view-map').tap();
  assert.equal(await landscape.locator('#panel').getAttribute('data-sheet'),'compact');
  assert.equal(await landscape.locator('#query').inputValue(),'광주');
  await landscape.locator('#sheet-search').tap();await landscape.locator('#view-table').tap();await landscape.locator('#close-table').tap();
  await landscape.locator('#table-view').waitFor({state:'hidden'});
  assert.equal(await landscape.locator('#panel').getAttribute('data-sheet'),'compact');
  assert.equal(await landscape.locator('#query').inputValue(),'광주');
  await landscape.locator('#sheet-search').tap();await landscape.keyboard.press('Escape');
  assert.equal(await landscape.locator('#panel').getAttribute('data-sheet'),'compact');
  assert.equal(await landscape.locator('#query').inputValue(),'광주');
  assert(await landscape.locator('#list-toggle').evaluate(el=>el===document.activeElement));
  await landscape.locator('#sheet-search').tap();await landscape.locator('.card[data-id="gwangju"]').tap();
  await landscape.locator('#minimize-detail').tap();await landscape.locator('#sheet-search').tap();
  assert.equal(await landscape.locator('#panel').getAttribute('data-sheet'),'expanded');
  assert.equal(new URL(landscape.url()).searchParams.has('venue'),false);
  assert(await landscape.locator('#query').evaluate(el=>el===document.activeElement));
  await landscape.close();
  const offlinePage=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await offlinePage.clock.install({time:new Date('2026-11-30T17:20:00+09:00')});
  let available=false,loads=0;
  const changing=structuredClone(snapshot),cinema=changing.theaters.find(t=>t.id==='gwangju');
  cinema.driveThru=nearbyFixture(cinema);
  cinema.schedule={date:'2026-11-30',status:'confirmed',source:'https://example.org/program',checkedAt:'2026-11-29T23:55:00+09:00',lastAttemptFailedAt:'2026-11-30T07:00:00+09:00',shows:[{time:'18:00',title:'초기 회차'}]};
  cinema.upcomingSchedules=[{date:'2026-12-01',status:'none',source:cinema.scheduleUrl,checkedAt:cinema.schedule.checkedAt,shows:[]}];
  await offlinePage.route('**/theater-data/latest.json',route=>{loads++;return available?route.fulfill({json:changing}):route.fulfill({status:503,body:'offline'});});
  await offlinePage.goto(addr);await offlinePage.locator('#catalog-status').waitFor();
  await offlinePage.locator('#sheet-search').click();await offlinePage.locator('#query').fill('광주');
  assert(await offlinePage.locator('#retry-catalog').isVisible());
  assert.equal(await offlinePage.locator('#recovery').isVisible(),false);
  available=true;await offlinePage.locator('#retry-catalog').click();
  const retainedCard=offlinePage.locator('.card[data-id="gwangju"]');
  assert.equal(await retainedCard.locator('.checked-label').innerText(),'어제 확인');
  assert.match(await offlinePage.locator('#browse-day option:checked').textContent(),/1곳 확인/);
  await retainedCard.click();
  const stops=offlinePage.locator('#detail .drive-thru');
  assert.equal(await stops.evaluate(el=>el.open),false);
  await stops.locator('summary').click();
  assert.match(await stops.locator('li').innerText(),/차로 약 5분.*3.2km/);
  assert.match(await stops.locator('li').innerText(),/매장 24시간/);
  assert.match(decodeURIComponent(await stops.locator('li a').getAttribute('href')),/map\.naver\.com\/p\/search\/맥도날드 테스트DT/);
  assert.match(await offlinePage.locator('#detail .schedule-update').innerText(),/어제 확인.*23:55/);
  assert.equal(await offlinePage.locator('#detail .schedule-update a').getAttribute('href'),cinema.scheduleUrl);
  assert.match(await offlinePage.locator('#detail-day option').nth(1).textContent(),/상영 없음/);
  assert.match(await offlinePage.locator('#detail-day option').nth(2).textContent(),/시간표 미확인/);
  assert.equal(await offlinePage.locator('.week-program dd').nth(1).locator('a').getAttribute('href'),cinema.scheduleUrl);
  assert.equal(new URL(offlinePage.url()).searchParams.get('q'),'광주');
  const program=offlinePage.locator('#detail .showtimes .upcoming');
  assert.match(await program.innerText(),/초기 회차/);
  cinema.schedule.shows=[{time:'20:15',title:'정정된 회차'}];
  delete cinema.schedule.lastAttemptFailedAt;
  cinema.schedule.checkedAt='2026-11-30T17:24:00+09:00';
  await offlinePage.clock.fastForward(6*60000);
  await offlinePage.waitForFunction(()=>document.querySelector('#detail .upcoming')?.textContent.includes('정정된 회차'));
  assert(loads>=3);assert.match(await program.innerText(),/20:15/);
  assert(await stops.evaluate(el=>el.open&&el.querySelector('summary')===document.activeElement));
  assert.equal(await offlinePage.locator('#detail .schedule-update').count(),0);
  await stops.getByRole('button',{name:'주변 지도 보기'}).click();
  assert.equal(await offlinePage.locator('#panel').getAttribute('data-sheet'),'peek');
  await offlinePage.locator('.dt-pin').tap();
  await offlinePage.locator('#drive-thru-routes [data-active] .road-line').waitFor();
  assert.equal(await offlinePage.locator('#stop-card a').getAttribute('href'),await stops.locator('li a').getAttribute('href'));
  await offlinePage.locator('.stop-close').tap();
  await offlinePage.locator('#dismiss-peek').tap();
  await offlinePage.locator('#drive-thru-pins').waitFor({state:'hidden'});
  assert.equal(await offlinePage.locator('#drive-thru-routes path').count(),0);
  await offlinePage.goto(addr+'/?view=table&q=광주');
  const fare=offlinePage.locator('[data-venue="gwangju"] .price-notes');
  await fare.locator('summary').click();await fare.locator('summary').focus();await offlinePage.clock.fastForward(61000);
  assert(await fare.evaluate(el=>el.open&&el.querySelector('summary')===document.activeElement));
  assert((await fare.locator('summary').boundingBox()).height>=44);
  const retired=await offlinePage.request.get(addr+'/theaters/cinemed/');
  assert.equal(retired.status(),404);assert.match(await retired.text(),/자동차극장 지도 보기/);
  await offlinePage.goto(addr+'/?venue=cinemed');await offlinePage.locator('#missing-venue').waitFor();
  assert(!new URL(offlinePage.url()).searchParams.has('venue'));
  await offlinePage.locator('#find-another').tap();assert(await offlinePage.locator('#query').evaluate(el=>el===document.activeElement));
  const excluded=offlinePage.locator('#excluded');
  if(await excluded.isVisible()){
    await excluded.click();
    const include=offlinePage.locator('[data-filter="unverified"]');
    assert(await include.evaluate(el=>el===document.activeElement));
    await include.click();assert.equal(await excluded.isVisible(),false);
  }
  await offlinePage.goto(addr+'/?venue=gwangju&date=2026-11-29');await offlinePage.locator('#date-recovery[open]').waitFor();
  assert.equal(new URL(offlinePage.url()).searchParams.get('date'),'2026-11-29');
  assert.match(await offlinePage.locator('#date-recovery-title').innerText(),/2026\.11\.29/);
  await offlinePage.locator('#date-today').click();await offlinePage.locator('#detail[open]').waitFor();
  assert.equal(new URL(offlinePage.url()).searchParams.get('date'),null);
  const dayPicker=offlinePage.locator('#detail-day');
  assert.equal(await dayPicker.inputValue(),'2026-11-30');
  await dayPicker.selectOption('2026-12-01');
  await dayPicker.press('Alt+ArrowDown');await offlinePage.keyboard.press('ArrowDown');await offlinePage.keyboard.press('Escape');
  assert.equal(await dayPicker.inputValue(),'2026-12-01');
  assert.equal(new URL(offlinePage.url()).searchParams.get('venue'),'gwangju');
  await dayPicker.press('Alt+ArrowDown');await offlinePage.keyboard.press('ArrowDown');await offlinePage.keyboard.press('Enter');
  assert.equal(new URL(offlinePage.url()).searchParams.get('date'),'2026-12-02');await offlinePage.close();
  const journey=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await journey.clock.install({time:new Date('2026-11-30T18:00:00+09:00')});
  await journey.goto(addr);await journey.waitForFunction(()=>!document.querySelector('#view-table').disabled);
  assert((await journey.locator('#panel').boundingBox()).height<=100);
  const mapPins=()=>journey.locator('#pins .pin').evaluateAll(nodes=>nodes.map(el=>({key:el.dataset.key,x:parseFloat(el.style.left),y:parseFloat(el.style.top)})));
  const visiblePin=journey.locator('#pins .pin:not(.group)').first();
  await visiblePin.waitFor();const beforePin=await mapPins(),pinId=await visiblePin.getAttribute('data-key');
  await visiblePin.tap();await journey.locator('.pin.chosen[data-key="'+pinId+'"]').waitFor();
  assert.deepEqual((await mapPins()).map(p=>p.key),beforePin.map(p=>p.key));
  await journey.locator('#dismiss-peek').tap();await journey.waitForURL(url=>!url.searchParams.has('venue'));
  await journey.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const afterPin=await mapPins();
  assert.deepEqual(afterPin.map(p=>p.key),beforePin.map(p=>p.key));
  assert(afterPin.every((p,i)=>Math.abs(p.x-beforePin[i].x)<1&&Math.abs(p.y-beforePin[i].y)<1),'Clearing a visible pin restores the same map landmarks');
  // Pinching around a visible landmark must magnify its distance from the touch midpoint.
  const landmark=beforePin.find(pin=>pin.x>55&&pin.x<335&&pin.y>110&&pin.y<620);
  assert(landmark,'Seoul opens with a visible landmark for the touch check');
  const midpoint={x:landmark.x,y:landmark.y+50};
  const cdp=await journey.context().newCDPSession(journey);
  const contacts=gap=>[-1,1].map((side,i)=>({id:i+1,x:midpoint.x+side*gap,y:midpoint.y,radiusX:3,radiusY:3}));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:contacts(24)});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:contacts(48)});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await journey.waitForFunction(({key,y})=>Math.abs(parseFloat(document.querySelector('.pin[data-key="'+key+'"]')?.style.top)-(y-100))<2,{key:landmark.key,y:midpoint.y});
  assert.equal(await journey.locator('#panel').getAttribute('data-sheet'),'compact');
  await cdp.detach();
  await journey.locator('#sheet-table').click();await journey.locator('#close-table').click();
  assert.equal(await journey.locator('#pins [data-key*=jeju]').count(),0);
  await journey.locator('#fit').click();await journey.locator('.pin.group').first().waitFor();
  assert.equal(await journey.locator('.chip-row [aria-pressed=true]').count(),0);
  const group=journey.locator('.pin.group').first();
  const key=await group.getAttribute('data-key');
  await group.click();await journey.locator('.cluster-venue').first().click();
  assert.equal(await journey.locator('#panel').getAttribute('data-sheet'),'peek');
  assert((await journey.locator('#panel').boundingBox()).height<70);
  const chosenName=await journey.locator('#detail h2').textContent();
  assert.equal(await journey.locator('#sheet-label').innerText(),chosenName);
  const chosenPinUrl=journey.url(),chosenMap=await mapPins();
  await journey.locator('#sheet-search').tap();await journey.locator('#query').fill('오송');
  await journey.goBack();await journey.waitForFunction(()=>document.querySelector('#panel').dataset.sheet==='peek');
  assert.equal(journey.url(),chosenPinUrl);assert.equal(await journey.locator('#sheet-label').innerText(),chosenName);
  assert.deepEqual(await mapPins(),chosenMap);
  await journey.goForward();await journey.waitForFunction(()=>document.querySelector('#panel').dataset.sheet==='expanded');
  assert.equal(await journey.locator('#query').inputValue(),'오송');
  await journey.goBack();await journey.waitForFunction(()=>document.querySelector('#panel').dataset.sheet==='peek');
  await journey.locator('#list-toggle').tap();
  assert.equal(await journey.locator('#panel').getAttribute('data-sheet'),'expanded');
  assert(await journey.locator('#detail .actions').isVisible());
  await journey.goBack();
  await journey.waitForFunction(k=>document.activeElement?.dataset.key===k,key);
  const country=await mapPins();await group.tap();await journey.locator('.cluster-venue').first().tap();
  await journey.locator('#list-toggle').tap();await journey.locator('#minimize-detail').tap();await journey.locator('#dismiss-peek').tap();
  await journey.waitForFunction(k=>document.activeElement?.dataset.key===k&&!new URL(location.href).searchParams.has('venue'),key);
  assert.deepEqual(await mapPins(),country);
  await journey.goForward();await journey.locator('#detail[open]').waitFor();
  await journey.goBack();await journey.locator('#detail').waitFor({state:'hidden'});
  await journey.locator('#sheet-search').click();assert(await journey.locator('#query').evaluate(el=>el===document.activeElement));
  await journey.locator('#more').click();await journey.locator('[data-value="제주"]').click();
  await journey.locator('#more').click();await journey.locator('#tonight').click();
  // Force a genuine empty combination even on a future day with a confirmed Jeju program.
  await journey.locator('[name=q]').fill('존재하지않는극장');
  await journey.locator('#clear').click();
  assert.equal(new URL(journey.url()).searchParams.get('region'),'제주');
  if(await journey.locator('#recovery').isVisible()){
    await journey.getByRole('button',{name:'제주 전체 극장 보기',exact:true}).click();
    assert.equal(new URL(journey.url()).searchParams.get('region'),'제주');assert.equal(await journey.locator('#tonight').getAttribute('aria-pressed'),'false');
  }
  await journey.locator('#query').fill('해당 없음');await journey.locator('#recovery [data-reset]').click();
  assert.equal(await journey.locator('#query').inputValue(),'');
  assert.equal(new URL(journey.url()).searchParams.has('region'),false);
  const count=await journey.locator('.card').count();
  assert.equal(Number(await journey.locator('.region-row [data-value=""] .facet-count').innerText()),count);
  const source=await (await journey.request.get(addr+'/theater-data/latest.json')).json();
  const gwangju=source.theaters.find(t=>t.id==='gwangju');
  gwangju.schedule={date:'2026-11-30',status:'confirmed',source:'https://gwangjudit.co.kr/movies',checkedAt:'2026-11-30T07:00:00+09:00',shows:[
    {time:'19:20',title:'첫 회차',rating:'15세이상관람가',runtime:112,posterUrl:addr+'/broken-poster.jpg'},
    {time:'20:00',title:'둘째 회차',rating:'전체관람가'},
    {time:'21:00',title:'셋째 회차',rating:'12세이상관람가'},
    {time:'22:00',title:'마지막 회차',rating:'청소년관람불가'}
  ]};
  gwangju.upcomingSchedules=[{...gwangju.schedule,date:'2026-12-01',shows:[{time:'20:15',title:'화요일 검증 영화'}]}];
  await journey.route('**/theater-data/latest.json',r=>r.fulfill({json:source}));
  await journey.goto(addr+'/?q='+encodeURIComponent('마지막 회차'));await journey.locator('#sheet-table:enabled').waitFor();
  await journey.locator('#list-toggle').click();await journey.locator('.card[data-id="gwangju"]').click();
  assert.equal(await journey.locator('#dock-session').innerText(),'검색한 영화 22:00 마지막 회차');
  await journey.locator('#list-toggle').click();
  const match=journey.locator('[data-matched-show]');assert.match(await match.innerText(),/22:00/);
  assert(await match.evaluate(el=>el.getBoundingClientRect().top<el.closest('.detail-scroll').getBoundingClientRect().bottom));
  await journey.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async item=>{window.filmShare=item;}}));
  await journey.getByRole('button',{name:'공유하기'}).click();
  const sharedFilm=await journey.evaluate(()=>window.filmShare);
  assert.match(sharedFilm.text,/22:00 · 마지막 회차/);
  const filmUrl=new URL(sharedFilm.url);
  assert.equal(filmUrl.searchParams.get('film'),'마지막 회차');assert.equal(filmUrl.searchParams.get('date'),'2026-11-30');
  assert.equal(filmUrl.searchParams.get('time'),'22:00');
  const receiver=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await receiver.clock.install({time:new Date('2026-11-30T18:00:00+09:00')});
  const revised=structuredClone(source);
  revised.theaters.find(t=>t.id==='gwangju').schedule.shows.push({time:'23:10',title:'마지막 회차'});
  await receiver.route('**/theater-data/latest.json',r=>r.fulfill({json:revised}));
  await receiver.goto(addr+'/theaters/gwangju/week/'+filmUrl.search);await receiver.locator('#detail[open]').waitFor();
  assert.equal(await receiver.locator('#dock-session').innerText(),'공유한 회차 22:00 마지막 회차');
  await receiver.locator('#list-toggle').tap();
  await receiver.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async item=>{window.repeatShare=item;}}));
  await receiver.getByRole('button',{name:'23:10 마지막 회차 회차 공유'}).click();
  const secondInvite=await receiver.evaluate(()=>window.repeatShare);
  assert.equal(new URL(secondInvite.url).searchParams.get('time'),'23:10');assert.match(secondInvite.text,/23:10.*마지막 회차/);
  revised.theaters.find(t=>t.id==='gwangju').schedule.shows.find(row=>row.time==='22:00').title='마지막회차';
  await receiver.clock.fastForward(6*60000);
  await receiver.waitForFunction(()=>document.querySelector('.showtimes [data-matched-show] strong')?.textContent==='마지막회차');
  assert.doesNotMatch(await receiver.locator('#dock-session').textContent(),/확인된 회차 없음/);
  await receiver.clock.fastForward(4*3600000-6*60000+5000);
  assert.match(await receiver.locator('#dock-session').innerText(),/공유한 회차 22:00 마지막 회차.*시작됨/);
  assert.match(await receiver.locator('.showtimes .upcoming').innerText(),/23:10/);
  assert.equal(await receiver.locator('.actions .primary').textContent(),'다른 회차 보기');
  const updated=revised.theaters.find(t=>t.id==='gwangju').schedule;
  updated.shows=updated.shows.filter(row=>row.time!=='22:00');
  await receiver.clock.fastForward(6*60000);
  await receiver.waitForFunction(()=>document.querySelector('.actions .primary').textContent==='회차 확인');
  assert.match(await receiver.locator('#dock-session').textContent(),/22:00.*확인된 회차 없음/);
  assert.match(await receiver.locator('.missing-film').textContent(),/공유한 22:00 회차를 확인할 수 없어요/);
  await receiver.clock.fastForward(2*3600000);
  await receiver.locator('#date-recovery[open]').waitFor();
  assert.equal(new URL(receiver.url()).searchParams.get('date'),'2026-11-30');
  await receiver.locator('#date-today').click();
  assert.equal(await receiver.locator('#detail-day').inputValue(),'2026-12-01');
  await receiver.goto(addr+'/theaters/gwangju/week/?date=2026-12-01');await receiver.locator('#detail[open]').waitFor();
  await receiver.locator('#list-toggle').tap();
  await receiver.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async item=>{window.forwarded=item.url;}}));
  await receiver.getByRole('button',{name:'공유하기',exact:true}).click();
  const forwarded=new URL(await receiver.evaluate(()=>window.forwarded));
  assert.equal(forwarded.searchParams.get('date'),'2026-12-01');assert(forwarded.pathname.endsWith('/week/'));
  assert(new URL(await receiver.getByRole('link',{name:'극장 고유 주소'}).getAttribute('href'),addr).href.endsWith('/week/?date=2026-12-01'));
  await receiver.close();
  const late=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
  await late.clock.install({time:new Date('2026-11-30T21:59:55+09:00')});
  await late.route('**/theater-data/latest.json',r=>r.fulfill({json:source}));
  await late.goto(addr+'/?q='+encodeURIComponent('광주자동차')+'&remaining=on');
  await late.locator('#pins [data-key=gwangju]').focus();
  await late.clock.fastForward(10000);
  await late.waitForFunction(()=>document.activeElement===document.querySelector('#next-viewing-day'));
  await late.clock.fastForward(119*60000);
  await late.goto(addr+'/?q='+encodeURIComponent('광주자동차'));await late.locator('#next-viewing-day').waitFor();
  assert.equal(await late.locator('#dock-remaining').innerText(),'확인된 회차 모두 시작');
  assert((await late.locator('#panel').boundingBox()).height<=75);
  await late.locator('#next-viewing-day').tap();
  assert.match(await late.locator('#dock-remaining').innerText(),/12\/1 · 남은 회차 1곳/);
  assert.equal(await late.locator('#panel').getAttribute('data-sheet'),'compact');
  assert(await late.locator('#list-toggle').evaluate(el=>el===document.activeElement));
  const noShowDay=structuredClone(source);
  const noShowVenue=noShowDay.theaters.find(t=>t.id==='gwangju');
  noShowVenue.schedule={...noShowVenue.schedule,status:'none',shows:[]};
  await late.clock.setSystemTime(new Date('2026-11-30T18:00:00+09:00'));
  await late.route('**/theater-data/latest.json',r=>r.fulfill({json:noShowDay}));
  await late.goto(addr+'/?q='+encodeURIComponent('광주자동차'));await late.locator('#next-viewing-day').waitFor();
  assert.equal(await late.locator('#dock-remaining').innerText(),'상영 없음');
  assert.equal(await late.locator('#next-viewing-day').innerText(),'내일 보기');
  await late.close();
  await journey.locator('#detail-day').selectOption('2026-12-01');
  await journey.locator('#minimize-detail').click();assert.equal(await journey.locator('#dock-session').innerText(),'12/1 · 마지막 회차 · 확인된 회차 없음');
  await journey.locator('#list-toggle').click();await journey.locator('#detail .close').click();
  await journey.locator('#browse-day').waitFor();
  assert.equal(await journey.locator('#browse-day').inputValue(),'2026-12-01');
  assert.equal(new URL(journey.url()).searchParams.get('date'),'2026-12-01');
  await journey.clock.pauseAt(new Date('2026-11-30T19:19:59+09:00'));
  await journey.goto(addr+'/theaters/gwangju/');await journey.waitForFunction(()=>document.querySelector('.showtimes .upcoming')?.textContent.includes('첫 회차'));
  await journey.waitForFunction(()=>document.querySelector('#detail .film-art')?.hidden);
  assert.equal(await journey.locator('#return-label').innerText(),'지도로');
  assert.equal(new URL(journey.url()).searchParams.get('venue'),'gwangju');
  assert.equal(new URL(journey.url()).hash,'#explore');
  assert.match(await journey.locator('#detail .basis-date').textContent(),/11월 30일\(월\) 기준/);
  assert.equal(await journey.locator('.film-poster svg').count(),4);
  assert.deepEqual(await journey.locator('.age').allTextContents(),['15','전체','12','청불']);
  assert.match(await journey.locator('.showtimes .upcoming').innerText(),/112분/);
  assert((await journey.locator('#panel').boundingBox()).height<844*.50);
  if(gwangju.price?.startsWith('차량 1대 23,000원'))assert.equal(await journey.locator('#detail .cta-fare').innerText(),'1대 23,000원');
  await journey.setViewportSize({width:320,height:568});
  assert.match(await journey.locator('.compact-program').innerText(),/20:00.*둘째 회차/s);
  assert.equal(await journey.locator('#sheet-label').innerText(),'전체 4회 보기');
  await journey.locator('#list-toggle').click();
  const visibleStart=await journey.locator('.showtimes li').first().evaluate(el=>{
    const row=el.getBoundingClientRect(),scroll=el.closest('.detail-scroll').getBoundingClientRect();
    return row.top>=scroll.top&&row.top<scroll.bottom;
  });
  assert(visibleStart,'The compact showtime action scrolls directly to the full schedule');
  await journey.setViewportSize({width:390,height:844});
  await journey.locator('#minimize-detail').click();assert.equal(await journey.locator('#panel').getAttribute('data-sheet'),'peek');
  assert((await journey.locator('#panel').boundingBox()).height<84);assert.equal(new URL(journey.url()).searchParams.get('venue'),'gwangju');
  await journey.locator('#list-toggle').click();await journey.locator('#detail[open]').waitFor();
  assert.equal(await journey.locator('#panel').getAttribute('data-sheet'),'expanded');
  const simulateSwipe=(top,delta=-100)=>journey.locator('#detail .detail-scroll').evaluate((scroll,{top,delta})=>{
    scroll.scrollTop=top;
    for(const [type,y] of [['touchstart',180],['touchend',180+delta]]){
      const event=new Event(type,{bubbles:true});
      Object.assign(event,{touches:[{clientX:80,clientY:y}],changedTouches:[{clientX:80,clientY:y}]});
      scroll.dispatchEvent(event);
    }
  },{top,delta});
  await simulateSwipe(0,100);assert.equal(await journey.locator('#panel').getAttribute('data-sheet'),'detail');
  await simulateSwipe(100);assert.equal(await journey.locator('#panel').getAttribute('data-sheet'),'detail');
  await simulateSwipe(0);assert.equal(await journey.locator('#panel').getAttribute('data-sheet'),'expanded');
  const poster=await journey.locator('.film-poster').first().boundingBox();assert(Math.abs(poster.width-38)<0.01);assert(Math.abs(poster.height-54)<0.01);
  await journey.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>window.copiedAddress=text}}));
  await journey.getByRole('button',{name:'주소 복사'}).click();
  assert.equal(await journey.evaluate(()=>window.copiedAddress),gwangju.address);
  assert.equal(await journey.locator('.copy-status').innerText(),'주소를 복사했습니다.');
  const shared=await journey.locator('link[rel=canonical]').getAttribute('href')+'theaters/gwangju/';
  await journey.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async value=>{window.shared=value.url;}}));
  await journey.getByRole('button',{name:'공유하기'}).click();
  assert.equal(await journey.evaluate(()=>window.shared),shared);
  assert.equal(await journey.locator('#share-toast').textContent(),'');
  await journey.evaluate(()=>Object.defineProperty(navigator,'share',{value:async()=>{throw new DOMException('Canceled','AbortError');}}));
  await journey.getByRole('button',{name:'공유하기'}).click();
  assert.equal(await journey.evaluate(()=>window.copiedAddress),shared);
  assert.match(await journey.locator('#share-toast').textContent(),/극장 링크가 복사되었습니다/);
  await journey.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:null}));
  await journey.getByRole('button',{name:'주소 복사'}).click();assert.equal(await journey.evaluate(()=>getSelection().toString()),gwangju.address);
  await journey.clock.runFor(1000);
  assert.match(await journey.locator('.showtimes .upcoming').innerText(),/둘째 회차/);
  const pastRow=journey.locator('.showtimes .past');
  assert.equal(await pastRow.evaluate(el=>getComputedStyle(el).opacity),'1');
  assert.equal(await pastRow.locator('.film-poster').evaluate(el=>getComputedStyle(el).opacity),'0.45');
  assert.match(await journey.locator('.showtimes .past').innerText(),/상영 중/);
  await journey.clock.runFor(1000);
  assert.equal(await journey.locator('#share-toast').textContent(),'');
  await journey.evaluate(()=>{
    document.execCommand=()=>false;
    Object.defineProperty(navigator,'share',{configurable:true,value:()=>new Promise((resolve,reject)=>{window.dismissNativeShare=()=>reject(new DOMException('Canceled','AbortError'));})});
  });
  await journey.getByRole('button',{name:'공유하기'}).click();
  await journey.clock.fastForward(60000);
  await journey.evaluate(()=>window.dismissNativeShare());
  const manual=journey.getByRole('textbox',{name:'공유할 극장 링크'});
  await manual.evaluate(el=>el.setSelectionRange(1,8));
  await journey.clock.fastForward(60000);
  assert.deepEqual(await manual.evaluate(el=>[el.value,el===document.activeElement,el.selectionStart,el.selectionEnd]),[shared,true,1,8]);
  await journey.getByRole('button',{name:'링크 복사 안내 닫기'}).click();
  const sessionAction=journey.locator('[data-share-start="21:00"]');
  await sessionAction.click();await journey.clock.fastForward(60000);await journey.evaluate(()=>window.dismissNativeShare());
  assert.equal(new URL(await manual.inputValue()).searchParams.get('time'),'21:00');
  await journey.getByRole('button',{name:'링크 복사 안내 닫기'}).click();
  assert(await sessionAction.evaluate(el=>el===document.activeElement));
  await journey.clock.fastForward(120*60000);
  assert.match(await journey.locator('.showtimes .past').first().innerText(),/상영 종료/);
  await journey.clock.fastForward(3*60*60000);
  assert.match(await journey.locator('.showtimes').innerText(),/화요일 검증 영화/);
  assert.doesNotMatch(await journey.locator('.showtimes').innerText(),/마지막 회차/);
  await journey.goto(addr+'/?view=table&date=2026-12-02');
  await journey.locator('#browse-day').selectOption('2026-12-01');
  await journey.locator('#query').fill('화요일 검증 영화');
  assert.equal(await journey.locator('#compare-rows tr').count(),1);
  const comparisonHref=await journey.locator('[data-open-venue]').getAttribute('href');
  assert.equal(new URL(comparisonHref,addr).searchParams.get('film'),'화요일 검증 영화');
  const newTab=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await newTab.clock.install({time:new Date('2026-11-30T20:00:00+09:00')});
  await newTab.route('**/theater-data/latest.json',route=>route.fulfill({json:source}));
  await newTab.goto(new URL(comparisonHref,addr).href);
  await newTab.locator('#detail-day').selectOption('2026-12-02');
  assert.match(await newTab.locator('#dock-session').textContent(),/화요일 검증 영화 · 확인된 회차 없음/);
  assert.equal(new URL(await newTab.getByRole('link',{name:'극장 고유 주소'}).getAttribute('href'),addr).searchParams.get('film'),'화요일 검증 영화');
  await newTab.close();
  await journey.locator('[data-open-venue]').click();
  assert.equal(await journey.locator('#return-label').innerText(),'비교표로');
  await journey.locator('#detail-day').selectOption('2026-12-02');
  await journey.evaluate(()=>{
    Object.defineProperty(navigator,'share',{configurable:true,value:undefined});
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.futureShare=text;}}});
  });
  await journey.getByRole('button',{name:'공유하기'}).click();
  await journey.waitForFunction(()=>!!window.futureShare);
  const futureUrl=new URL(await journey.evaluate(()=>window.futureShare));
  assert.equal(futureUrl.searchParams.get('film'),'화요일 검증 영화');
  assert(futureUrl.pathname.endsWith('/theaters/gwangju/week/'));
  assert.equal(futureUrl.searchParams.get('date'),'2026-12-02');
  const footerHref=await journey.getByRole('link',{name:'극장 고유 주소'}).getAttribute('href');
  const canonical=await journey.locator('link[rel="canonical"]').getAttribute('href');
  assert.equal(new URL(footerHref,canonical).href,futureUrl.href);
  await journey.goto(addr+'/theaters/gwangju/week/'+futureUrl.search);
  await journey.locator('#detail[open]').waitFor();
  assert.equal(await journey.locator('#detail-day').inputValue(),'2026-12-02');
  assert.equal(await journey.locator('.showtimes li').count(),0);
  if(await journey.locator('#panel').getAttribute('data-sheet')!=='expanded')await journey.locator('#list-toggle').click();
  await journey.locator('.week-program summary').click();
  const weekRow=journey.locator('.week-program dl>div').nth(1);
  await weekRow.scrollIntoViewIfNeeded();
  const readingPosition=await journey.locator('.detail-scroll').evaluate(el=>el.scrollTop);
  await journey.locator('#minimize-detail').tap();await journey.clock.fastForward(61000);
  await journey.locator('#list-toggle').tap();
  assert.equal(await journey.locator('#panel').getAttribute('data-sheet'),'expanded');
  assert(await journey.locator('.week-program').evaluate(el=>el.open));
  assert(Math.abs(await journey.locator('.detail-scroll').evaluate(el=>el.scrollTop)-readingPosition)<3);
  assert.equal(await journey.locator('.week-program dt').count(),7);
  assert.match(await journey.locator('.week-program dl').innerText(),/화요일 검증 영화/);
  await journey.reload();await journey.locator('#detail[open]').waitFor();
  assert.equal(await journey.locator('#detail-day').inputValue(),'2026-12-02');
  await journey.close();console.log('PASS viewport return, keyboard focus, mobile recovery and shared page minute rollover');
  for(const table of [false,true]){
    const expiring=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await expiring.clock.install({time:new Date('2026-11-30T21:59:58+09:00')});
    await expiring.clock.pauseAt(new Date('2026-11-30T21:59:59+09:00'));
    await expiring.route('**/theater-data/latest.json',r=>r.fulfill({json:{...source,theaters:[gwangju]}}));
    await expiring.goto(addr+'/?remaining=on&q='+encodeURIComponent('마지막 회차')+(table?'&view=table':''));
    if(!table)await expiring.locator('#list-toggle').click();
    await expiring.locator(table?'[data-open-venue]':'.card').first().focus();
    await expiring.clock.fastForward(1500);await expiring.locator('#recovery').waitFor();
    const reset=expiring.locator('#recovery [data-reset]');
    assert(await reset.evaluate(el=>el===document.activeElement));
    await expiring.clock.fastForward(60000);assert(await reset.evaluate(el=>el===document.activeElement));
    await expiring.keyboard.press('Enter');assert.equal(await expiring.locator('#query').inputValue(),'');
    await expiring.close();
  }
  for(const [name,width,height] of [['desktop',1440,1000],['mobile',390,844]]){
    const page=await browser.newPage({viewport:{width,height}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(addr);const first=page.locator('.card').first();await page.locator('.pin').first().waitFor();
    const fonts=await page.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].filter(f=>f.family.includes('Cinema Map UI')&&f.status==='loaded').length;});
    assert(fonts>=2,'Korean UI weights must load from the Pages build');
    const mapBox = await page.locator('.map').boundingBox();
    assert.equal(mapBox.x,0);assert.equal(mapBox.y,0);assert.equal(mapBox.width,width);assert.equal(mapBox.height,height);
    const panelBox=await page.locator('#panel').boundingBox();
    assert(await page.locator('#catalog-summary').innerText().then(text=>/^등록 \d+곳 · 오늘 상영 확인 \d+곳$/.test(text)));
    if(name==='desktop'){assert.equal(panelBox.x,16);assert.equal(panelBox.width,420);}
    if(name==='desktop')assert.equal(await page.locator('#result-scope').innerText(),'전국 극장');
    else {assert.equal(panelBox.x,0);assert.equal(panelBox.y+panelBox.height,height);}
    assert(mapBox.y + mapBox.height <= height + 1, 'Map fits in the viewport');
    if (name === 'mobile') {
      assert.equal(await page.locator('#panel').getAttribute('data-sheet'),'compact');
      assert.equal(await first.isVisible(),false);assert(panelBox.height<=100);
      const grip=await page.locator('#list-toggle').boundingBox();
      await page.mouse.move(grip.x+grip.width/2,grip.y+10);await page.mouse.down();await page.mouse.move(grip.x+grip.width/2,grip.y-100,{steps:6});await page.mouse.up();
      assert.equal(await page.locator('#panel').getAttribute('data-sheet'),'expanded');
    }
    await first.waitFor();
    await page.screenshot({path:out+'/'+name+'.png',fullPage:true});
    await page.locator('#guide-open').click();
    const summary = page.locator('.static-index summary');
    await summary.click();
    assert(await page.locator('.static-index').evaluate(el => el.open));
    await summary.click();
    for (const source of await page.locator('#sources a').all()) {
      await source.scrollIntoViewIfNeeded();
      assert(await source.evaluate(link => {
        const box = link.getClientRects()[0];
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return link.contains(hit);
      }), 'Cinema list must not cover source links');
    }
    await page.keyboard.press('Escape');
    await page.locator('#sheet-table:visible,#view-table:visible').click();
    await page.locator('#table-view[open]').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('view'),'table');
    assert.equal(await page.locator('#compare-rows .stopped').count(),0);
    assert.equal(await page.locator('#compare-rows tr').count(),await page.locator('.card').count());
    const layout=await page.locator('.cinema-table').evaluate(t=>({
      row:getComputedStyle(t.tBodies[0].rows[0]).display,head:getComputedStyle(t.tHead.rows[0].cells[0]).position,
      width:t.getBoundingClientRect().width,available:document.querySelector('#compare-results').clientWidth
    }));
    assert(layout.width<=layout.available+1);
    if(name==='mobile')assert.equal(layout.row,'grid');else assert.equal(layout.head,'sticky');
    await page.screenshot({path:out+'/'+name+'-table.png'});
    await page.locator('#compare-sort').selectOption('name');
    await page.locator('#compare-filters [data-value="호남·제주"]').click();
    await page.locator('#query').fill('광주자동차');
    assert.equal(await page.locator('#compare-rows tr').count(),1);
    await page.locator('[data-open-venue]').click();
    await page.locator('#detail[open]').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('venue'),'gwangju');
    assert.equal(new URL(page.url()).searchParams.has('view'),false);
    await page.goBack();await page.locator('#table-view[open]').waitFor();
    assert.equal(await page.locator('#query').inputValue(),'광주자동차');
    assert(await page.locator('[data-open-venue]').evaluate(a=>a===document.activeElement));
    await page.reload();await page.locator('#table-view[open]').waitFor();
    assert.equal(await page.locator('#compare-rows tr').count(),1);
    await page.locator('#query').fill('없는극장');await page.locator('#clear').click();
    await page.locator('#compare-filters [data-filter="region"][data-value=""]').click();
    await page.locator('#close-table').click();await page.locator('#table-view').waitFor({state:'hidden'});
    assert.equal(await page.locator('#query').inputValue(),'');
    await page.locator('#sheet-table:visible,#view-table:visible').click();await page.locator('#query').fill('광주자동차');
    await page.goBack();await page.locator('#table-view').waitFor({state:'hidden'});
    assert.equal(await page.locator('#query').inputValue(),'광주자동차');
    assert.equal(new URL(page.url()).searchParams.get('q'),'광주자동차');
    if(await page.locator('#sheet-search').isVisible())await page.locator('#sheet-search').click();
    await page.locator('#query-clear').click();
    await page.locator('#tonight').click();assert(new URL(page.url()).searchParams.has('tonight'));await page.locator('#tonight').click();
    await page.locator('[name=q]').fill('광주자동차');assert.equal(await page.locator('.card').count(),1);await first.click();
    await page.locator('dialog[open] h2').waitFor();
    assert.deepEqual(await page.locator('#detail .policies dt').allTextContents(),['관람 요금','차량 (SUV·RV)','발권 방식','음식·매점']);
    assert.equal(await page.locator('#detail .fm').innerText(),'FM 주파수 현장 안내');
    assert.equal(await page.locator('#detail .hero-links .hero-chip').count(),3);
    assert((await page.locator('#detail a.primary').getAttribute('href')).startsWith('https://'));
    const parkingMap=await page.getByRole('link',{name:'네이버지도에서 주차장 보기'}).getAttribute('href');
    assert(decodeURI(parkingMap).includes('생용동 117'));
    assert.equal(await page.locator('.map').isVisible(),true);assert((await page.locator('#detail h2').innerText()).includes('광주'));const action=await page.locator('#detail .actions').boundingBox();const sheet=await page.locator('#panel').boundingBox();assert(action.y+action.height<=sheet.y+sheet.height+1);assert.equal(await page.locator('#detail a[href^="nmap:"],#detail a[href^="tmap:"]').count(),0);await page.screenshot({path:out+'/'+name+'-detail.png'});
    const lastCard=page.locator('#detail .policies dl>div').last();
    await lastCard.evaluate(el=>el.scrollIntoView({block:'end'}));
    const lastBox=await lastCard.boundingBox();assert(lastBox.y+lastBox.height<=action.y+1);
    const pane=page.locator('#detail .detail-scroll');assert(await pane.evaluate(el=>parseFloat(getComputedStyle(el).paddingBottom)>=88));
    assert(await page.locator('#detail .actions').evaluate(el=>getComputedStyle(el).boxShadow!=='none'));
    await page.keyboard.press('Escape');
    if(await page.locator('#sheet-search').isVisible())await page.locator('#sheet-search').click();
    await page.locator('[name=q]').fill('xxxx');await page.locator('#clear').click();assert(await page.locator('.card').count()>1);
    await page.locator('#more').click();await page.locator('[data-value="제주"]').click();assert((await page.locator('.card').allInnerTexts()).every(v=>v.includes('제주')));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
    await page.clock.install({time:new Date('2037-12-01T00:01:00+09:00')});
    await page.goto(addr+'/theaters/gwangju/');await page.locator('#detail[open]').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('venue'),'gwangju');assert.equal(await page.locator('.showtimes li').count(),0);await page.close();
    const plain=await browser.newPage({javaScriptEnabled:false});await plain.goto(addr+'/theaters/gwangju/');assert.equal(await plain.locator('.showtimes li,.weather li').count(),0);assert(await plain.locator('a[href^="tel:"]').count()>0);await plain.close();console.log(name+' search, filters, dialog, static page and viewport passed');
  }
} finally {await browser?.close();server.kill();}
