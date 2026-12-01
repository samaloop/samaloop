const {spawn}=require('node:child_process');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const assert=require('node:assert/strict');
exports.run=async({base,cookies,coachSlug})=>{
 const output=fs.mkdtempSync(path.join(os.tmpdir(),'samaloop-profile-visual-'));
 const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${path.join(output,'profile')}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let ws;
 try{
  const endpoint=await new Promise((resolve,reject)=>{let message='';const timer=setTimeout(()=>reject(new Error('Browser startup timeout')),15000);chrome.stderr.on('data',data=>{message+=data;const match=message.match(/DevTools listening on (ws:\/\/\S+)/);if(match){clearTimeout(timer);resolve(match[1]);}});chrome.on('error',reject);});
  ws=new WebSocket(endpoint);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  let seq=0;const pending=new Map();ws.addEventListener('message',event=>{const value=JSON.parse(event.data);if(pending.has(value.id)){const callbacks=pending.get(value.id);pending.delete(value.id);value.error?callbacks.reject(new Error(value.error.message)):callbacks.resolve(value.result);}});
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,sessionId}));});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const cdp=(method,params={})=>send(method,params,sessionId);await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
  for(const [name,value]of cookies)await cdp('Network.setCookie',{name,value,url:base,httpOnly:true,sameSite:'Lax'});
  const evaluate=async(expression)=>{const result=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||'Browser evaluation failed');return result.result.value;};
  const navigate=async(url)=>{const loaded=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Page load timeout')),25000);const listener=event=>{const message=JSON.parse(event.data);if(message.sessionId===sessionId&&message.method==='Page.loadEventFired'){clearTimeout(timer);ws.removeEventListener('message',listener);resolve();}};ws.addEventListener('message',listener);});await cdp('Page.navigate',{url});await loaded;};
  const wait=async(selector)=>evaluate(`new Promise((resolve,reject)=>{let attempts=0;const check=()=>document.querySelector(${JSON.stringify(selector)})?resolve(true):attempts++>100?reject(new Error('Missing element')):setTimeout(check,100);check();})`);
  for(const [tab,width,height]of [['profile',1440,1100],['history',1440,1100],['profile',390,844],['history',390,844]]){
   await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});await navigate(`${base}/account?tab=${tab}`);await wait(tab==='profile'?'#profile-name':'#profile-panel-history article');await evaluate('document.fonts.ready.then(()=>true)');
   assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false,`Overflow at ${width}`);
   if(tab==='history'){assert.equal(await evaluate('document.querySelectorAll("#profile-panel-history article").length'),3);}
   const shot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});const file=path.join(output,`${tab}-${width}.png`);fs.writeFileSync(file,Buffer.from(shot.data,'base64'));console.log(`PASS: ${tab} at ${width}px. Screenshot: ${file}`);
  }
  await navigate(`${base}/coach/${coachSlug}?book=1`);await wait('[role=dialog] input[name=name]');
  const filled=await evaluate(`({name:document.querySelector('[role=dialog] input[name=name]').value,phone:document.querySelector('[role=dialog] input[name=phone_number]').value,readOnly:document.querySelector('[role=dialog] input[name=name]').readOnly})`);assert.equal(filled.name,'Changed After Booking');assert.equal(filled.phone,'+6281234567890');assert.equal(filled.readOnly,true);
  const modalShot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});const modalFile=path.join(output,'booking-modal-390.png');fs.writeFileSync(modalFile,Buffer.from(modalShot.data,'base64'));
  await evaluate(`document.querySelector('[role=dialog] button[aria-label]').click()`);
  await evaluate(`Array.from(document.querySelectorAll('button')).find(button=>button.textContent.includes('Jadwalkan Sesi Pertemuan')).click()`);
  await wait('[role=dialog] input[name=name]');
  console.log('PASS: booking resumes for selected coach, autofills read-only fields, and reopens correctly. Screenshot: '+modalFile);
  await cdp('Network.clearBrowserCookies');await navigate(`${base}/coach/${coachSlug}?book=1`);
  await evaluate(`new Promise((resolve,reject)=>{let attempts=0;const check=()=>location.pathname==='/login'?resolve(true):attempts++>100?reject(new Error('Login gate missing')):setTimeout(check,100);check();})`).catch(async()=>{await new Promise(resolve=>setTimeout(resolve,1000));});
  assert.match(await evaluate('location.pathname'),/^\/login$/);console.log('PASS: guest booking redirects to sign-in.');
 }finally{ws?.close();chrome.kill();}
};
