// Scrapers read the static head. KakaoTalk's in-app browser still opens the map.
if(!/kakaotalk[-_/ ]?scrap|facebookexternalhit|facebot|meta-externalagent|yeti\/|daumoa|twitterbot|linkedinbot|slackbot|discordbot|bot\b|crawler|spider|preview/i.test(navigator.userAgent)){
  const target=new URL(document.querySelector('.standalone a.back').href);
  const day=new URL(location.href).searchParams.get('date');
  if(/^\d{4}-\d{2}-\d{2}$/.test(day))target.searchParams.set('date',day);
  window.location.replace(target.href);
}
