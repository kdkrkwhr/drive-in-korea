import {movieRating, plainText} from './schedules.mjs';
import {validRow} from '../model.mjs';

const origin = 'https://www.kobis.or.kr';
export const kobisSchedulePage = origin+'/kobis/business/mast/thea/findTheaterSchedule.do';
const titleKey = title => title.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

async function formRequest(page, action, fields, load) {
  const cookie=page.headers.getSetCookie().map(line=>line.split(';')[0]).filter(pair=>pair.startsWith('JSESSIONID=')).join('; ');
  return load(origin+action,{method:'POST',redirect:'error',
    headers:cookie?{Cookie:cookie}:{},body:new URLSearchParams(fields)});
}

// A district selection has no theater code until the public directory lists this exact venue.
export async function districtTheater(url, names, load) {
  const selected=new URL(url),wide=selected.searchParams.get('wideareaCd'),base=selected.searchParams.get('basareaCd');
  if(!url.startsWith(kobisSchedulePage+'?')||!/^\d{7}$/.test(wide)||!/^\d{9}$/.test(base))throw Error('Invalid KOBIS district');
  const page=await load(url);
  const action=page.html.match(/\$\.post\("(\/kobis\/business\/mast\/thea\/findTheaCdList\.do\?CSRFToken=[^"\s]+)"/)?.[1];
  if(!action)throw Error('Missing KOBIS directory form');
  const reply=await formRequest(page,action,{sWideareaCd:wide,sBasareaCd:base},load);
  const {theaCdList}=JSON.parse(reply.html);
  if(!Array.isArray(theaCdList)||theaCdList.some(v=>!/^\d{6}$/.test(v.cd)||typeof v.cdNm!=='string'))throw Error('Invalid KOBIS directory');
  const keys=new Set(names.map(titleKey));
  const found=theaCdList.filter(v=>keys.has(titleKey(v.cdNm)));
  if(found.length!==1)return null;
  selected.searchParams.set('theaCd',found[0].cd);
  return selected.href;
}

const scheduleTitle=title=>titleKey(title).replace(/[,，:：·]/g,'');

export function includesShows(official, operator) {
  return operator.every(row=>official.some(k=>k.time===row.time&&scheduleTitle(k.title)===scheduleTitle(row.title)));
}

// Keep operator times on a disagreement. Add new films and extra sessions of a film
// only if KOBIS also lists every operator time for that film.
export function additionalShows(operator, official) {
  return official.filter(row=>{
    const matches=operator.filter(r=>scheduleTitle(r.title)===scheduleTitle(row.title));
    return !matches.some(r=>r.time===row.time)&&includesShows(official,matches);
  }).map(row=>({...row,title:operator.find(r=>scheduleTitle(r.title)===scheduleTitle(row.title))?.title??row.title}));
}

// The public form selects the venue on GET, then requests its schedule for one KST business date.
export async function kobisSchedule(url, day, load) {
  const theaterCode=new URL(url).searchParams.get('theaCd');
  if(!url.startsWith(kobisSchedulePage+'?')||!/^\d{6}$/.test(theaterCode)||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error('Invalid KOBIS schedule selection');
  const page=await load(url);
  const selection=page.html.match(/\bvar\s+theaCd\s*=\s*"(\d{6})"/)?.[1];
  const action=page.html.match(/\$\.post\("(\/kobis\/business\/mast\/thea\/findSchedule\.do\?CSRFToken=[^"\s]+)"/)?.[1];
  if(selection!==theaterCode||!action)throw Error('Missing KOBIS theater form');
  const showDt=day.replaceAll('-','');
  const response=await formRequest(page,action,{theaCd:theaterCode,showDt},load);
  const data=JSON.parse(response.html);
  if(!Array.isArray(data.schedule)||!data.theater?.length)throw Error('Missing KOBIS schedule response');
  const shows=[];
  for(const film of data.schedule){
    const title=film.movieNm?.replace(/\s*\((?:디지털|디지털자막|디지털더빙)\)\s*$/,'').trim();
    if(!title||typeof film.showTm!=='string')throw Error('Invalid KOBIS film');
    for(const start of film.showTm.split(',')){
      const digits=start.trim();
      if(!/^\d{4}$/.test(digits))throw Error('Invalid KOBIS showtime');
      const row={title,time:digits.slice(0,2)+':'+digits.slice(2)};
      if(validRow(row)){
        if(/^\d{8}$/.test(film.movieCd))row.kobisMovieCode=film.movieCd;
        shows.push(row);
      }
    }
  }
  return {html:JSON.stringify({theaCd:theaterCode,showDt,schedule:data.schedule}),program:{shows},receivedAt:response.receivedAt};
}

// The result count includes partial matches. Inspect every result before treating a title as unique.
async function findCodes(title, releaseDate, load) {
  const search = new URL('/kobis/business/mast/mvie/searchMovieList.do', origin);
  search.searchParams.set('sMovName', title);
  if (releaseDate) {
    search.searchParams.set('sOpenYearS', releaseDate);
    search.searchParams.set('sOpenYearE', releaseDate);
  }
  const seen = new Set(), matches = [];
  for (let page = 1; page <= 5; page++) {
    search.searchParams.set('curPage', page);
    const html = await load(search.href);
    const total = html.match(/class="total">\s*총\s*<em[^>]*>([\d,]+)<\/em>/)?.[1];
    if (!total) return [];
    const count = Number(total.replaceAll(',', ''));
    const table = html.match(/<table\b[^>]*>\s*<caption[^>]*>검색 결과<\/caption>([\s\S]*?)<\/table>/i)?.[1];
    const before = seen.size;
    for (const row of (table || '').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const film = row[1].match(/<a\b[^>]*onclick="mstView\('movie','([0-9A-Za-z]+)'\)[^"]*"[^>]*>([^<]*)<\/a>/i);
      if (!film || seen.has(film[1])) continue;
      seen.add(film[1]);
      if (titleKey(plainText(film[2])) === titleKey(title)) matches.push(film[1]);
    }
    if (seen.size === count) return matches;
    if (before === seen.size) break;
  }
  return [];
}

function filmInfo(html, url) {
  const facts = new Map();
  for (const entry of html.matchAll(/<dt>([^<]+)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/gi)) {
    facts.set(entry[1].trim(), plainText(entry[2]));
  }
  const basic = html.match(/<div class="info_basic">([\s\S]*?)<div class="desc">/)?.[1] || '';
  const poster = basic.match(/<div class="thumb">\s*<img\b[^>]*\bsrc="(\/common\/mast\/movie\/[\w./-]+\.(?:jpg|jpeg|png|webp))"/i)?.[1];
  const minutes = Number(facts.get('상영시간')?.match(/^(\d+)분(?:\s*\d+초)?$/)?.[1]);
  return {
    releaseDate: facts.get('개봉일자'),
    rating: movieRating(facts.get('관람등급')),
    runtime: minutes > 0 && minutes <= 1440 ? minutes : null,
    posterUrl: poster ? new URL(poster, origin).href : null,
    metadataSource: url
  };
}

export function kobisLookup(fetchHtml) {
  const pages = new Map(), titles = new Map();
  function load(url) {
    if (!pages.has(url)) pages.set(url, fetchHtml(url));
    return pages.get(url);
  }
  return async function enrich(row) {
    try {
      const key = titleKey(row.title) + '|' + (row.releaseDate || '');
      const exactCode=/^\d{8}$/.test(row.kobisMovieCode)?row.kobisMovieCode:null;
      if (!exactCode&&!titles.has(key)) titles.set(key, findCodes(row.title, row.releaseDate, load));
      const codes = exactCode?[exactCode]:await titles.get(key);
      if (!codes.length || (codes.length > 1 && !row.releaseDate) || codes.length > 8) return row;
      const films = await Promise.all(codes.map(async code => {
        const url = origin + '/kobis/mobile/mast/mvie/searchMovieDtl.do?movieCd=' + code;
        return filmInfo(await load(url), url);
      }));
      const matches = row.releaseDate ? films.filter(film => film.releaseDate === row.releaseDate) : films;
      if (matches.length !== 1) return row;
      const {rating, runtime, posterUrl, metadataSource} = matches[0];
      if (!rating && !runtime && !posterUrl) return row;
      return {...row, rating:rating ?? row.rating, runtime:runtime ?? row.runtime, posterUrl:posterUrl ?? row.posterUrl, metadataSource};
    } catch {
      return row;
    }
  };
}
