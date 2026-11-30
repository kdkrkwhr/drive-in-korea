import { koreaDay, currentSchedule, matches, labels, escapeHtml } from './model.mjs?v=bcdc6f4bd85c';
import { details, dateLabel } from './detail-view.mjs?v=bcdc6f4bd85c';
import { setupMap } from './map-engine.mjs?v=bcdc6f4bd85c';

const form = document.querySelector('#filters');
const dialog = document.querySelector('#detail');
const list = document.querySelector('#list');
const directory = document.querySelector('.directory');
const listToggle = document.querySelector('#list-toggle');
const guide = document.querySelector('#guide');
const filterNames = ['q', 'region', 'suv', 'booking', 'food', 'tonight'];
let theaters = [];
let map;
let selected;
let returnFocus;
let day = koreaDay();

function paintDetails() {
  document.querySelector('#detail-content').innerHTML = details(selected, day);
  dialog.setAttribute('aria-label', selected.name);
}
function setExpanded(expanded) {
  directory.classList.toggle('expanded', expanded);
  listToggle.setAttribute('aria-expanded', String(expanded));
  listToggle.textContent = expanded ? '목록 접기' : '목록 열기';
}
function selectTheater(theater) {
  if (!dialog.open) returnFocus = document.activeElement;
  selected = theater;
  paintDetails();
  if (!dialog.open) dialog.show();
  dialog.scrollTop = 0;
  map?.focusVenue(theater);
  document.querySelector('.close').focus({ preventScroll: true });
}
function card(theater) {
  const schedule = currentSchedule(theater, day);
  const first = schedule.shows[0];
  const stopped = ['paused', 'closed'].includes(theater.operation);
  const text = first ? first.time + ' ' + first.title : stopped ? labels.operation[theater.operation] : labels.schedule[schedule.status];
  const active = schedule.status === 'confirmed';
  const e = escapeHtml;
  return `<a class="card" href="./theaters/${e(theater.id)}/" data-id="${e(theater.id)}"><span class="card-place">${e(theater.city)}</span><h3>${e(theater.name)}</h3><span class="badge ${active ? 'on' : ''}">${active ? '● ' : ''}${e(text)}</span><span class="arrow" aria-hidden="true">›</span></a>`;
}
function render() {
  day = koreaDay();
  document.querySelector('#day').textContent = dateLabel(day);
  const filters = Object.fromEntries(new FormData(form));
  const visible = theaters.filter(theater => matches(theater, filters, day));
  const extras = ['region', 'suv', 'booking', 'food'].filter(name => filters[name]).length;
  document.querySelector('#filter-count').textContent = extras ? String(extras) : '';
  document.querySelector('#count').textContent = visible.length + '곳';
  list.innerHTML = visible.length ? visible.map(card).join('') : '<div class="empty">조건에 맞는 극장이 없습니다.<button type="button" id="clear">필터 초기화</button></div>';
  if (selected && !visible.includes(selected)) dialog.close();
  map?.update(visible, visible.length !== theaters.length);
  if (selected && dialog.open) paintDetails();
}
function sync() {
  const url = new URL(location.href);
  const filters = new FormData(form);
  for (const name of filterNames) {
    if (filters.get(name)) url.searchParams.set(name, filters.get(name));
    else url.searchParams.delete(name);
  }
  history.replaceState(null, '', url);
  render();
}
async function start() {
  map = await setupMap(selectTheater);
  const response = await fetch('./theater-data/latest.json');
  if (!response.ok) throw Error(response.status);
  theaters = (await response.json()).theaters;
  const params = new URL(location.href).searchParams;
  for (const region of [...new Set(theaters.map(t => t.region))].sort()) form.region.add(new Option(region, region));
  for (const name of filterNames.filter(k => k !== 'tonight')) form.elements[name].value = params.get(name) || '';
  form.tonight.checked = params.has('tonight');
  render();
}
listToggle.onclick = () => setExpanded(!directory.classList.contains('expanded'));
form.addEventListener('input', () => { if (dialog.open) dialog.close(); sync(); });
form.addEventListener('submit', event => {
  event.preventDefault();
  if (getComputedStyle(listToggle).display !== 'none') setExpanded(true);
});
list.addEventListener('click', event => {
  const link = event.target.closest('[data-id]');
  if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    selectTheater(theaters.find(t => t.id === link.dataset.id));
  }
  if (event.target.id === 'clear') { form.reset(); sync(); form.q.focus(); }
});
document.querySelector('.close').onclick = () => dialog.close();
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  selected = null;
  if (returnFocus?.isConnected && returnFocus.getClientRects().length) returnFocus.focus({ preventScroll: true });
  else form.q.focus({ preventScroll: true });
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (guide.open) { guide.open = false; guide.querySelector('summary').focus(); }
  else if (dialog.open) dialog.close();
});
document.addEventListener('pointerdown', event => { if (!guide.contains(event.target)) guide.open = false; });
const tick = () => { if (koreaDay() !== day) render(); };
setInterval(tick, 15000);
document.addEventListener('visibilitychange', tick);
start().catch(error => {
  console.error(error);
  setExpanded(true);
  list.innerHTML = '<p class="empty">목록을 불러오지 못했습니다. <a href="">다시 시도</a></p>';
});
