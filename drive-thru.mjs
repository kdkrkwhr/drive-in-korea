import {isStopped} from './model.mjs?v=a3ebe8a9fc98';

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
