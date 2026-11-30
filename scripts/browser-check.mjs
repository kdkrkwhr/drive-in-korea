import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {setTimeout as pause} from 'node:timers/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const port=process.env.QA_PORT||'4184',addr='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['scripts/serve.mjs'],{env:{...process.env,PORT:port},stdio:'inherit',windowsHide:true});
let browser;
try {
  for(let i=0;i<60;i++){try{if((await fetch(addr)).ok)break;}catch{}await pause(250);}
  browser=await chromium.launch({args:['--mute-audio'],...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
  const out=process.env.SCREENSHOTS_DIR||'.100x/shots';await mkdir(out,{recursive:true});
  // Exercise the ordering of the production SDK without using the Naver account in CI.
  const sdkPage = await browser.newPage();
  await sdkPage.route('**/runtime-config.mjs*', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const naverKey="test-client";'
  }));
  await sdkPage.route('https://oapi.map.naver.com/**', route => route.fulfill({
    contentType: 'text/javascript',
    body: `window.initCinemaNaverMap();
      class TestMap {
        fitBounds() {} getCenter() {return null;} setCenter() {} setSize() {}
      }
      window.naver={maps:{Map:TestMap,LatLng:class {},Size:class {},LatLngBounds:class {},
        Marker:class {setMap() {}},Event:{addListener(){}}}};`
  }));
  await sdkPage.goto(addr);
  await sdkPage.waitForFunction(() => document.querySelector('#map-label').textContent === '네이버 지도');
  assert(await sdkPage.locator('#navermap').isVisible());
  await sdkPage.evaluate(() => window.navermap_authFailure());
  await sdkPage.locator('.pin').first().waitFor();
  assert(await sdkPage.locator('#atlasmap').isVisible());
  await sdkPage.close();
  for(const [name,width,height] of [['desktop',1440,1000],['mobile',390,844]]){
    const page=await browser.newPage({viewport:{width,height}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(addr);const first=page.locator('.card').first();await page.locator('.pin').first().waitFor();
    const mapBox = await page.locator('.map').boundingBox();
    assert(mapBox.height > height * .5, 'The map occupies most of the opening screen');
    assert(mapBox.y + mapBox.height <= height + 1, 'Map fits in the viewport');
    if (name === 'mobile') {
      assert.equal(await first.isVisible(), false);
      await page.locator('#list-toggle').click();
    }
    await first.waitFor();
    await page.screenshot({path:out+'/'+name+'.png',fullPage:true});
    await page.locator('#guide > summary').click();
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
    await page.locator('#tonight').check();assert(new URL(page.url()).searchParams.has('tonight'));await page.locator('#tonight').uncheck();
    await page.locator('[name=q]').fill('광주자동차');assert.equal(await page.locator('.card').count(),1);await first.click();
    await page.locator('dialog[open] h2').waitFor();
    assert((await page.locator('#detail a.primary').getAttribute('href')).startsWith('https://'));assert((await page.getByRole('link',{name:'네이버 지도에서 주소 보기'}).getAttribute('href')).startsWith('https://map.naver.com/'));
    assert.equal(await page.locator('.map').isVisible(),true);assert((await page.locator('dialog h2').innerText()).includes('광주'));await page.screenshot({path:out+'/'+name+'-detail.png'});
    await page.keyboard.press('Escape');await page.locator('[name=q]').fill('xxxx');await page.locator('#clear').click();assert(await page.locator('.card').count()>1);
    await page.locator('#filter-options > summary').click();
    await page.locator('[name=region]').selectOption('제주');assert((await page.locator('.card').allInnerTexts()).every(v=>v.includes('제주')));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
    await page.clock.install({time:new Date('2037-12-01T00:01:00+09:00')});await page.route('**/latest.json',route=>route.abort());
    await page.goto(addr+'/theaters/gwangju/');assert.equal(await page.locator('h1').count(),1);assert.equal(await page.locator('.showtimes li').count(),0);await page.close();
    const plain=await browser.newPage({javaScriptEnabled:false});await plain.goto(addr+'/theaters/gwangju/');assert.equal(await plain.locator('.showtimes li,.weather li').count(),0);assert(await plain.locator('a[href^="tel:"]').count()>0);await plain.close();console.log(name+' search, filters, dialog, static page and viewport passed');
  }
} finally {await browser?.close();server.kill();}
