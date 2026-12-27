/**
 * Yacob Digital Drive upload backend.
 * Files belong to the Google account that deploys this web app.
 * Order deletion permanently removes the related files from the dedicated folder.
 */
const YD = {
  PROJECT: 'envizionwork',
  API_KEY: 'AIzaSyDLeM4MrsA1Qzq7_QcQfTJKk049vOVOO4',
  ADMINS: ['yousefokour2018@gmail.com','maryamnusir@gmail.com','yacob13579@gmail.com','envizionupdates@gmail.com'],
  ORIGINS: ['https://envizion.work','https://www.envizion.work'],
  FOLDER_KEY: 'YD_DRIVE_FOLDER_ID',
  MAX: 20 * 1024 * 1024,
  TYPES: {
    'image/png':['png'], 'image/jpeg':['jpg','jpeg'], 'image/webp':['webp'],
    'application/pdf':['pdf'], 'application/zip':['zip'], 'model/stl':['stl'],
    'application/sla':['stl'], 'model/obj':['obj'], 'model/gltf-binary':['glb'],
    'application/octet-stream':['stl','obj','glb','3mf']
  }
};

function setupYacobDrive() {
  const p = PropertiesService.getScriptProperties();
  let id = p.getProperty(YD.FOLDER_KEY), folder = null;
  if (id) { try { folder = DriveApp.getFolderById(id); } catch (e) {} }
  if (!folder) {
    folder = DriveApp.createFolder('Yacob Digital — Temporary Customer Uploads');
    id = folder.getId(); p.setProperty(YD.FOLDER_KEY, id);
  }
  Logger.log('Ready: ' + folder.getName() + ' (' + id + ')');
  return {folderId:id, name:folder.getName()};
}

function doGet(e) {
  const n = String(e && e.parameter && e.parameter.n || '');
  if (!/^[a-f0-9]{24,80}$/i.test(n)) return HtmlService.createHtmlOutput('Yacob Digital Drive bridge. Open it from the shop.');
  return HtmlService.createHtmlOutput(bridge_(n)).setTitle('Yacob Digital Drive bridge')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function bridge_(nonce) {
  return '<!doctype html><html><head><meta charset="utf-8"></head><body><script>(function(){' +
    'const N=' + JSON.stringify(nonce) + ',O=' + JSON.stringify(YD.ORIGINS) + ';' +
    'function send(d,o){parent.postMessage(Object.assign({nonce:N},d),o)}' +
    'window.addEventListener("message",function(e){if(e.source!==parent||O.indexOf(e.origin)<0)return;' +
    'const m=e.data;if(!m||m.type!=="yd-drive-request"||m.nonce!==N||!m.payload||!m.id)return;' +
    'google.script.run.withSuccessHandler(function(r){send({type:"yd-drive-result",id:m.id,result:r},e.origin)})' +
    '.withFailureHandler(function(x){send({type:"yd-drive-result",id:m.id,error:String(x&&x.message||x)},e.origin)})' +
    '.ydDriveApi(m.payload)});O.forEach(function(o){send({type:"yd-drive-ready"},o)});})();</script></body></html>';
}

function ydDriveApi(p) {
  if (!p || typeof p !== 'object') throw new Error('Invalid request.');
  const u = verifyUser_(String(p.idToken || '')), a = String(p.action || '');
  if (a === 'uploadFile') return uploadFile_(p,u);
  if (a === 'deleteOrderFiles') return deleteOrderFiles_(p,u);
  if (a === 'deleteFile') return deleteOneFile_(p,u);
  if (a === 'deleteProductModel') return deleteProductModel_(p,u);
  if (a === 'deleteManagedFile') { if (!u.admin) throw new Error('Administrator access required.'); deleteManaged_(String(p.driveFileId || '')); return {deleted:true}; }
  if (a === 'readProductModel') return readProductModel_(p,u);
  throw new Error('Unsupported Drive action.');
}

function verifyUser_(token) {
  if (!token || token.length > 12000) throw new Error('Sign in again to use file uploads.');
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(YD.API_KEY), {
    method:'post',contentType:'application/json',payload:JSON.stringify({idToken:token}),muteHttpExceptions:true
  });
  const b = JSON.parse(r.getContentText() || '{}'), u = b.users && b.users[0];
  if (r.getResponseCode() !== 200 || !u || !u.localId || !u.email || u.emailVerified !== true) throw new Error('A verified Google sign-in is required.');
  return {uid:String(u.localId),email:String(u.email).toLowerCase(),admin:YD.ADMINS.indexOf(String(u.email).toLowerCase()) >= 0};
}
function fsUrl_(path) { return 'https://firestore.googleapis.com/v1/projects/'+YD.PROJECT+'/databases/(default)/documents/'+path; }
function fsGet_(path,token) {
  const r=UrlFetchApp.fetch(fsUrl_(path),{headers:{Authorization:'Bearer '+token},muteHttpExceptions:true});
  if(r.getResponseCode()===404)return null;
  if(r.getResponseCode()!==200)throw new Error('Firestore permission check failed (HTTP '+r.getResponseCode()+').');
  return JSON.parse(r.getContentText()||'{}');
}
function fsVal_(v) {
  if(!v||typeof v!=='object')return null;
  if('stringValue'in v)return v.stringValue;
  if('integerValue'in v)return Number(v.integerValue);
  if('doubleValue'in v)return Number(v.doubleValue);
  if('booleanValue'in v)return v.booleanValue;
  if('nullValue'in v)return null;
  if(v.arrayValue)return(v.arrayValue.values||[]).map(fsVal_);
  if(v.mapValue)return fsFields_(v.mapValue.fields||{});
  if(v.timestampValue)return v.timestampValue;
  return null;
}
function fsFields_(f) { const o={};Object.keys(f||{}).forEach(k=>o[k]=fsVal_(f[k]));return o; }
function order_(id,u,token) {
  if(!/^[A-Za-z0-9_-]{5,150}$/.test(id))throw new Error('Invalid order reference.');
  const d=fsGet_('orders/'+encodeURIComponent(id),token);
  if(!d||!d.fields)throw new Error('Order not found.');
  const o=fsFields_(d.fields);
  if(!u.admin&&o.uid!==u.uid)throw new Error('You do not have access to this order.');
  return o;
}
function messages_(id,token) {
  const r=UrlFetchApp.fetch(fsUrl_('orders/'+encodeURIComponent(id)+'/messages?pageSize=1000'),{headers:{Authorization:'Bearer '+token},muteHttpExceptions:true});
  if(r.getResponseCode()===404)return[];
  if(r.getResponseCode()!==200)throw new Error('Could not inspect order messages (HTTP '+r.getResponseCode()+').');
  return(JSON.parse(r.getContentText()||'{}').documents||[]).map(d=>fsFields_(d.fields||{}));
}
function folder_() {
  const id=PropertiesService.getScriptProperties().getProperty(YD.FOLDER_KEY);
  if(!id)throw new Error('Run setupYacobDrive() once in Apps Script first.');
  return DriveApp.getFolderById(id);
}
function fileName_(s) { return String(s||'upload').replace(/[^A-Za-z0-9._-]/g,'_').slice(0,120)||'upload'; }
function checkFile_(d) {
  const name=fileName_(d.name),mime=String(d.mimeType||'application/octet-stream').toLowerCase(),ext=(name.split('.').pop()||'').toLowerCase();
  if(!(YD.TYPES[mime]||[]).includes(ext))throw new Error('This file type is not supported.');
  const size=Number(d.size||0);
  if(!(size>0&&size<=YD.MAX)||!d.base64||String(d.base64).length>Math.ceil(YD.MAX*1.4))throw new Error('Each file must be 1 byte–20 MB.');
  return{name,mimeType:mime,size};
}
function share_(file,order) {
  const recipients={};const email=String(order.email||'').toLowerCase().trim();if(email)recipients[email]=1;
  YD.ADMINS.forEach(x=>recipients[x]=1);
  const owner=file.getOwner(),ownerEmail=owner&&owner.getEmail?String(owner.getEmail()).toLowerCase():'';
  Object.keys(recipients).forEach(x=>{if(x&&x!==ownerEmail)file.addViewer(x)});
}
function shareAdmins_(file) {
  const owner=file.getOwner(),email=owner&&owner.getEmail?String(owner.getEmail()).toLowerCase():'';
  YD.ADMINS.forEach(x=>{if(x!==email)file.addViewer(x)});
}
function uploadFile_(p,u) {
  const d=p.file||{},f=checkFile_(d),purpose=String(p.purpose||'');let o=null;
  if(purpose==='productModel'){if(!u.admin)throw new Error('Only administrators can upload product models.')}
  else {
    o=order_(String(p.orderId||''),u,String(p.idToken||''));
    if(purpose==='designPreview'){
      if(!u.admin)throw new Error('Only administrators can send design proofs.');
      if(o.paid===true||['Paid','In Production','Ready','Shipped','Delivered'].includes(o.status))throw new Error('This order is locked after payment.');
    } else if(purpose==='request'){
      if(!u.admin&&(o.paid===true||['Paid','In Production','Ready','Shipped','Delivered','Cancelled','Refunded'].includes(o.status)))throw new Error('This order no longer accepts request attachments.');
    } else if(purpose!=='message')throw new Error('Invalid upload purpose.');
  }
  const bytes=Utilities.base64Decode(String(d.base64));if(bytes.length!==f.size)throw new Error('Upload size mismatch.');
  const file=folder_().createFile(Utilities.newBlob(bytes,f.mimeType,f.name));
  try{file.setDescription('Yacob Digital temporary file. '+purpose+'. Order: '+String(p.orderId||'none')+'. Uploader UID: '+u.uid);if(o)share_(file,o);else shareAdmins_(file)}
  catch(e){deleteManaged_(file.getId());throw new Error('Drive could not share this file with the order participants. Check Drive sharing settings.')}
  const id=file.getId();
  return{driveFileId:id,name:f.name,mimeType:f.mimeType,size:f.size,purpose:purpose,uploadedByUid:u.uid,uploadedByEmail:u.email,
    viewUrl:file.getUrl(),downloadUrl:'https://drive.google.com/uc?export=download&id='+encodeURIComponent(id),
    thumbnailUrl:'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w1600',createdAt:new Date().toISOString()};
}
function managed_(id) {
  if(!/^[A-Za-z0-9_-]{10,200}$/.test(String(id||'')))throw new Error('Invalid Drive file ID.');
  const f=DriveApp.getFileById(id),folderId=PropertiesService.getScriptProperties().getProperty(YD.FOLDER_KEY),it=f.getParents();let ok=false;
  while(it.hasNext())if(it.next().getId()===folderId)ok=true;
  if(!ok)throw new Error('This file is outside the Yacob Digital upload folder.');
  return f;
}
function deleteManaged_(id) {
  managed_(id);
  const r=UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(id),{
    method:'delete',headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true
  });
  if(![200,204,404].includes(r.getResponseCode()))throw new Error('Google Drive deletion failed (HTTP '+r.getResponseCode()+').');
}
function collectIds_(o,msgs) {
  const ids=[];function add(x){if(x&&x.driveFileId)ids.push(String(x.driveFileId))}
  (o.files||[]).forEach(add);add(o.designReview);(msgs||[]).forEach(m=>(m.files||[]).forEach(add));
  return Array.from(new Set(ids));
}
function deleteOrderFiles_(p,u) {
  if(!u.admin)throw new Error('Only administrators can delete an order and its stored files.');
  const token=String(p.idToken||''),id=String(p.orderId||''),o=order_(id,u,token),msgs=messages_(id,token),ids=collectIds_(o,msgs);
  ids.forEach(deleteManaged_);
  return{deleted:ids.length};
}
function deleteOneFile_(p,u) {
  const token=String(p.idToken||''),id=String(p.orderId||''),fileId=String(p.driveFileId||''),o=order_(id,u,token),msgs=messages_(id,token);
  if(!collectIds_(o,msgs).includes(fileId))throw new Error('This file is not attached to the order.');
  const attached=[...(o.files||[]),o.designReview,...msgs.flatMap(m=>m.files||[])].filter(Boolean).find(x=>String(x.driveFileId||'')===fileId);
  if(!u.admin&&(o.uid!==u.uid||!attached||attached.uploadedByUid!==u.uid||o.paid===true||['Paid','In Production','Ready','Shipped','Delivered'].includes(o.status)))throw new Error('You can delete only your own attachments before the order is locked.');
  deleteManaged_(fileId);return{deleted:true,driveFileId:fileId};
}
function deleteProductModel_(p,u) {
  if(!u.admin)throw new Error('Only administrators can delete product model files.');
  const id=String(p.productId||'');if(!/^[A-Za-z0-9_-]{5,150}$/.test(id))throw new Error('Invalid product reference.');
  const d=fsGet_('products/'+encodeURIComponent(id),String(p.idToken||''));if(!d||!d.fields)return{deleted:false};
  const model=fsFields_(d.fields).modelFile||{};if(model.driveFileId)deleteManaged_(String(model.driveFileId));return{deleted:!!model.driveFileId};
}
function readProductModel_(p,u) {
  const id=String(p.productId||'');if(!/^[A-Za-z0-9_-]{5,150}$/.test(id))throw new Error('Invalid product reference.');
  const d=fsGet_('products/'+encodeURIComponent(id),String(p.idToken||''));if(!d||!d.fields)throw new Error('Product not found.');
  const product=fsFields_(d.fields);if(!u.admin&&Number(product.live||0)!==1)throw new Error('Product is not published.');
  const model=product.modelFile||{};if(!model.driveFileId)throw new Error('No 3D model is attached.');
  const blob=managed_(String(model.driveFileId)).getBlob(),bytes=blob.getBytes();if(bytes.length>YD.MAX)throw new Error('Model exceeds the preview size limit.');
  return{name:blob.getName(),mimeType:blob.getContentType()||model.mimeType||'application/octet-stream',base64:Utilities.base64Encode(bytes)};
}
