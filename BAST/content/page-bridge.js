(() => {
  if (window.__BAST_HISTORY_OBSERVER__) return;
  window.__BAST_HISTORY_OBSERVER__ = true;
  const original=history.pushState;
  if(typeof original!=="function")return;
  let timestamps=[];
  try {
    history.pushState=new Proxy(original,{
      apply(target,thisArg,args) {
        const now=Date.now();timestamps=timestamps.filter(t=>now-t<60000);timestamps.push(now);
        if(timestamps.length>=18)window.dispatchEvent(new CustomEvent("bast:history-pressure",{detail:{count:timestamps.length}}));
        return Reflect.apply(target,thisArg,args);
      }
    });
  } catch { /* A site may freeze or replace the History API. */ }
})();
