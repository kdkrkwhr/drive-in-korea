import {movieRating, plainText} from './schedules.mjs';

const origin = 'https://www.kobis.or.kr';
const titleKey = title => title.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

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
      if (!titles.has(key)) titles.set(key, findCodes(row.title, row.releaseDate, load));
      const codes = await titles.get(key);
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
