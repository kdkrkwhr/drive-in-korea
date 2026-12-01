import {isStopped} from './model.mjs?v=a793aacab57c';

// OSRM's polyline5 encodes signed latitude/longitude deltas in 5-bit chunks.
export function routePoints(encoded) {
  if (typeof encoded !== 'string' || !encoded.length || encoded.length > 65536) return [];
  const points=[];
  let value=0, shift=0, lat=0, lon=0, readingLat=true;
  for (let i=0;i<encoded.length;i++) {
    const bits=encoded.charCodeAt(i)-63;
    if (bits<0 || bits>63 || shift>25) return [];
    value|=(bits&31)<<shift;
    if (bits&32) {shift+=5;continue;}
    const delta=(value&1)?~(value>>>1):value>>>1;
    if (readingLat) lat+=delta;
    else {
      lon+=delta;
      if (Math.abs(lat)>9000000 || Math.abs(lon)>18000000) return [];
      points.push({lat:lat/100000,lon:lon/100000});
    }
    readingLat=!readingLat;value=0;shift=0;
  }
  return readingLat && shift===0 && points.length>=2 ? points : [];
}

const geometryCache=new WeakMap();
export function stopRoute(stop) {
  if (!geometryCache.has(stop)) geometryCache.set(stop,routePoints(stop.roadPath));
  return geometryCache.get(stop);
}

export function nearbyStops(venue, day) {
  if (!venue?.driveThru || isStopped(venue)) return [];
  return venue.driveThru.stops.filter(stop => !day || stop.dtHours?.[day] !== '휴점')
    .sort((a,b) => (a.seconds ?? Infinity) - (b.seconds ?? Infinity) ||
      a.airMeters - b.airMeters || a.name.localeCompare(b.name,'ko')).slice(0,3);
}

export function describeStop(stop, day, checkedOn) {
  const coffee = stop.key.startsWith('starbucks-');
  const name = (coffee ? '스타벅스 ' : '맥도날드 ') + stop.name;
  const km = meters => (meters/1000).toFixed(1) + 'km';
  const route = Number.isFinite(stop.seconds) && Number.isFinite(stop.roadMeters)
    ? '차로 약 ' + Math.max(1,Math.round(stop.seconds/60)) + '분 · ' + km(stop.roadMeters)
    : '직선 ' + km(stop.airMeters) + ' · 주행시간 미확인';
  let hours = stop.hours ? '매장 ' + stop.hours : '매장 시간 미확인';
  if (coffee) {
    hours = day ? (stop.dtHours?.[day] ? 'DT ' + stop.dtHours[day] : 'DT 시간 미확인') : '관람일별 DT 운영';
    if (stop.dtHours?.[day] && stop.hoursCheckedOn && stop.hoursCheckedOn !== checkedOn) hours += ' · ' + stop.hoursCheckedOn + ' 확인';
  }
  return {name, route, hours, art: coffee ? 'coffee' : 'burger', url: 'https://map.naver.com/p/search/' + encodeURIComponent(name)};
}
