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
} finally {
  await rm(cwd, { recursive: true, force: true });
}
