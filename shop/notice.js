(()=>{
const t = 'We are currently not accepting orders or selling products. Please do not place orders, attempt to purchase products, or make any payments.';
const s=document.createElement('style');
s.textContent='#pfNotice{position:sticky;top:0;z-index:99;height:38px;overflow:hidden;white-space:nowrap;background:#c4122f;color:#fff;font:700 15px/38px system-ui,sans-serif}#pfNotice span{display:inline-block;padding-left:100%;animation:pfmove 22s linear infinite}@keyframes pfmove{to{transform:translateX(-100%)}}nav,body.adm #nav{top:38px!important}@media(prefers-reduced-motion:reduce){#pfNotice{height:auto;white-space:normal;text-align:center;line-height:1.4;padding:8px}#pfNotice span{animation:none;padding:0}nav,body.adm #nav{top:0!important}#pfNotice{position:static}}';
const b=document.createElement('div');b.id='pfNotice';b.setAttribute('role','note');
const x=document.createElement('span');x.textContent=t;b.append(x);
document.head.append(s);document.body.prepend(b);
})();
