export function observeMinute(refresh) {
  let timer;
  function schedule(){
    clearTimeout(timer);
    refresh();
    timer=setTimeout(schedule,60000-(Date.now()%60000));
  }
  window.addEventListener('pageshow',schedule);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  schedule();
}
