// Scrapers read the static head. KakaoTalk's in-app browser still opens the map.
if(!/kakaotalk[-_/ ]?scrap|facebookexternalhit|facebot|meta-externalagent|yeti\/|daumoa|twitterbot|linkedinbot|slackbot|discordbot|bot\b|crawler|spider|preview/i.test(navigator.userAgent)){
  const target=new URL(document.querySelector('.standalone a.back').href);
  const params=new URL(location.href).searchParams,day=params.get('date'),film=params.get('film');
  if(film&&film.length<=120){
    target.searchParams.set('film',film);
    const time=params.get('time');
    if(/^([01]\d|2[0-3]):[0-5]\d$/.test(time))target.searchParams.set('time',time);
  }
  if(/^\d{4}-\d{2}-\d{2}$/.test(day))target.searchParams.set('date',day);
  window.location.replace(target.href);
}
