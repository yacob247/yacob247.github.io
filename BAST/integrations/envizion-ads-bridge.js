(() => {
  // Does not modify Envizion Ads files. A participating page can dispatch
  // "envizion:request-bast-status" and listen for "envizion:bast-status".
  if(window.__BAST_ENVIZION_ADAPTER__)return;
  window.__BAST_ENVIZION_ADAPTER__=true;
  window.addEventListener("envizion:request-bast-status",()=>{
    window.dispatchEvent(new CustomEvent("envizion:bast-status",{
      detail:{available:true,origin:location.origin,integration:"BAST page bridge"}
    }));
  });
  window.addEventListener("bast:runtime",event=>{
    window.dispatchEvent(new CustomEvent("envizion:bast-runtime",{detail:event.detail||{}}));
  });
  window.addEventListener("bast:status",event=>{
    window.dispatchEvent(new CustomEvent("envizion:bast-status",{detail:{available:true,...(event.detail||{})}}));
  });
})();
