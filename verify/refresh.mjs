import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { koreaDay } from '../model.mjs';

const catalog = JSON.parse(await readFile(new URL('../theater-data/theaters-master.json', import.meta.url)));
const venue = { ...catalog.find(t => t.id === 'gwangju'), scheduleUrl: null };
const old = {
  version: 1, updatedAt: '2000-01-01T00:00:00Z',
  theaters: [{ ...venue, weather: null, schedule: {
    date: '2000-01-01', status: 'confirmed', source: venue.source,
    checkedAt: '2000-01-01T00:00:00Z', shows: [{ time: '19:20', title: '검증용 영화' }]
  } }]
};
validate(old);
const invalid = structuredClone(old);
invalid.theaters[0].arrival.lat = 90;
assert.throws(() => validate(invalid), 'out-of-range arrival coordinates must fail validation');

const cwd = await mkdtemp(join(tmpdir(), 'drive-in-refresh-'));
try {
  const dir = join(cwd, 'theater-data');
  await mkdir(dir);
  await writeFile(join(dir, 'theaters-master.json'), JSON.stringify([venue]));
  await writeFile(join(dir, 'latest.json'), JSON.stringify(old));
  await writeFile(join(dir, 'verified-notices.json'), '[]');
  const offline = join(cwd, 'offline.mjs');
  await writeFile(offline, "globalThis.fetch = async () => { throw Error('Offline fixture'); };");
  const summaryFile = join(cwd, 'summary.md');
  const collector = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('../scripts/fetch-html-and-weather.mjs', import.meta.url));
  execFileSync(process.execPath, ['--import', pathToFileURL(offline).href, collector], {
    cwd, env: { ...process.env, GITHUB_STEP_SUMMARY: summaryFile, USE_CODEX: '0', KMA_SERVICE_KEY: '' }, stdio: 'pipe'
  });
  const latest = validate(JSON.parse(await readFile(join(dir, 'latest.json'))));
  const day = koreaDay(new Date(latest.updatedAt));
  assert.deepEqual(latest, JSON.parse(await readFile(join(dir, 'archive', day + '.json'))));
  assert.equal(latest.theaters[0].schedule.status, 'unavailable');
  const summary = await readFile(summaryFile, 'utf8');
  assert.ok(summary.includes('확인 필요 1곳'), 'the summary must count the unavailable schedule');
  assert.ok(summary.includes('재확인 필요: ' + venue.name), 'the summary must identify the lost confirmed venue');
  console.log('PASS offline refresh, invalid arrival, daily archive and confirmation-loss summary');
  const venues=catalog.filter(t=>['jeju','pocheon','starlight'].includes(t.id));
  const show={time:'19:30',title:'검증 영화',runtime:null,rating:null,posterUrl:null};
  const seen=new Date().toISOString();
  const current={version:2,updatedAt:seen,theaters:venues.map(t=>({...t,weather:null,schedule:{
    date:day,source:t.scheduleUrl,checkedAt:seen,...(t.id==='jeju'?{status:'confirmed',shows:[show]}:
      {status:'unavailable',shows:[],reason:'undatedProgram',listedShows:[show]})
  }}))};
  await writeFile(join(dir,'theaters-master.json'),JSON.stringify(venues));
  await writeFile(join(dir,'latest.json'),JSON.stringify(validate(current)));
  await writeFile(offline,"globalThis.fetch=async url=>{if(String(url).includes('expocinema'))throw Error('offline');return new Response('<html>no readable board</html>');};");
  execFileSync(process.execPath,['--import',pathToFileURL(offline).href,collector],{cwd,env:{...process.env,USE_CODEX:'0',KMA_SERVICE_KEY:''},stdio:'pipe'});
  const retried=validate(JSON.parse(await readFile(join(dir,'latest.json'))));
  for(const t of retried.theaters){
    assert(t.schedule.lastAttemptFailedAt);assert.equal(t.schedule.checkedAt,seen);
    assert.deepEqual(t.schedule.shows,t.id==='jeju'?[show]:[]);
    if(t.id!=='jeju')assert.deepEqual(t.schedule.listedShows,[show]);
  }
  console.log('PASS same-day public notices survive unreadable responses while undated rows stay separate');
  const guarded = await mkdtemp(join(tmpdir(), 'drive-in-guard-'));
  try {
    const guardedData = join(guarded, 'theater-data');
    await mkdir(guardedData);
    await writeFile(join(guardedData, 'theaters-master.json'), JSON.stringify(venues));
    await writeFile(join(guardedData, 'verified-notices.json'), '[]');
    const confirmed = validate({ ...current, updatedAt: new Date().toISOString() });
    await writeFile(join(guardedData, 'latest.json'), JSON.stringify(confirmed));
    const git = (...args) => execFileSync('git', args, { cwd: guarded, stdio: 'pipe', env: {
      ...process.env, GIT_AUTHOR_NAME: 'Tester', GIT_AUTHOR_EMAIL: 'tester@example.org',
      GIT_COMMITTER_NAME: 'Tester', GIT_COMMITTER_EMAIL: 'tester@example.org'
    } });
    git('init', '-q');
    git('add', '.');
    git('commit', '-q', '-m', 'Confirm today showtimes');
    const before = await readFile(join(guardedData, 'latest.json'), 'utf8');
    const guardSummary = join(guarded, 'summary-guard.md');
    execFileSync(process.execPath, ['--import', pathToFileURL(offline).href, collector], {
      cwd: guarded, env: { ...process.env, GITHUB_EVENT_NAME: 'schedule', GITHUB_STEP_SUMMARY: guardSummary, USE_CODEX: '0', KMA_SERVICE_KEY: '' }, stdio: 'pipe'
    });
    assert.equal(await readFile(join(guardedData, 'latest.json'), 'utf8'), before, 'a delayed schedule must not overwrite a snapshot confirmed today');
    assert.match(await readFile(guardSummary, 'utf8'), /수동 확인/, 'the skipped run must report the manual confirmation');
    execFileSync(process.execPath, ['--import', pathToFileURL(offline).href, collector], {
      cwd: guarded, env: { ...process.env, GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_STEP_SUMMARY: guardSummary, USE_CODEX: '0', KMA_SERVICE_KEY: '' }, stdio: 'pipe'
    });
    assert.notEqual(await readFile(join(guardedData, 'latest.json'), 'utf8'), before, 'workflow_dispatch must still collect');
    console.log('PASS delayed schedule keeps a manually confirmed snapshot while workflow_dispatch still collects');
  } finally {
    await rm(guarded, { recursive: true, force: true });
  }
} finally {
  await rm(cwd, { recursive: true, force: true });
}
