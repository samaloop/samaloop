// Headless Chrome visual QA using its DevTools protocol; no extra dependencies.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const output = fs.mkdtempSync(path.join(os.tmpdir(),'samaloop-auth-visual-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${path.join(output,'profile')}`,'about:blank'], {stdio:['ignore','ignore','pipe']});
let ws;
(async()=>{
 const endpoint = await new Promise((resolve,reject)=>{let text='';const timer=setTimeout(()=>reject(new Error('Chrome startup timed out')),15000);chrome.stderr.on('data',data=>{text+=data;const match=text.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1]);}});chrome.on('error',reject);});
 ws = new WebSocket(endpoint);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 let sequence=0;const pending=new Map();
 ws.addEventListener('message',event=>{const message=JSON.parse(event.data);if(message.id&&pending.has(message.id)){const {resolve,reject}=pending.get(message.id);pending.delete(message.id);message.error?reject(new Error(message.error.message)):resolve(message.result);}});
 const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,sessionId}));});
 const {targetId}=await send('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
 const cdp=(method,params={})=>send(method,params,sessionId);
 await cdp('Page.enable');await cdp('Runtime.enable');
 const evaluate=async(expression)=>{const result=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw new Error('Page evaluation failed: '+(result.exceptionDetails.exception?.description || result.exceptionDetails.text));return result.result.value;};
 for(const [page,width,height] of [['login',1440,1000],['register',1440,1100],['login',390,844],['register',390,844],['register',768,1024]]){
  await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
  const loaded = new Promise((resolve,reject) => {
    const timer=setTimeout(()=>reject(new Error('Page load timed out')),20000);
    const listener=event=>{const message=JSON.parse(event.data);if(message.method==='Page.loadEventFired' && message.sessionId===sessionId){clearTimeout(timer);ws.removeEventListener('message',listener);resolve();}};
    ws.addEventListener('message',listener);
  });
  await cdp('Page.navigate',{url:`http://localhost:3100/${page}`});
  await loaded;
  await evaluate(`new Promise(resolve => { const ready = () => document.querySelector('form input') && document.readyState === 'complete' ? resolve(true) : setTimeout(ready, 100); ready(); })`);
  await evaluate('document.fonts.ready.then(()=>true)');
  const metrics=await evaluate(`({overflow:document.documentElement.scrollWidth>innerWidth,inputs:[...document.querySelectorAll('main input')].every(input=>input.getBoundingClientRect().width>0),title:document.querySelector('h1')?.textContent})`);
  assert.equal(metrics.overflow,false,`Horizontal overflow on ${page} at ${width}`);assert.equal(metrics.inputs,true);
  await evaluate(`document.querySelector('button[aria-pressed]')?.click()`);
  assert.equal(await evaluate(`document.querySelector('#password').type`),'text');
  if(page==='register'){
   await evaluate(`(()=>{document.querySelector('#fullName').value='Visual QA';const email=document.querySelector('#email');const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(email,'visual-qa@samaloop-test.invalid');email.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#password').value='a long test passphrase';document.querySelector('#confirmPassword').value='a different passphrase';document.querySelectorAll('main input[type=checkbox]').forEach(input=>input.click());document.querySelector('main form').requestSubmit();})()`);
   await evaluate(`new Promise(resolve=>setTimeout(resolve,150))`);
   assert.match(await evaluate(`document.querySelector('main [role=alert]')?.textContent || ''`),/tidak cocok/);
  }
  const shot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
  const file=path.join(output,`${page}-${width}.png`);fs.writeFileSync(file,Buffer.from(shot.data,'base64'));
  console.log(`PASS: ${page} ${width}px — no overflow, visible fields, password toggle${page==='register'?', mismatch validation':''}. Screenshot: ${file}`);
 }
 await send('Target.closeTarget',{targetId});
})().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>{ws?.close();chrome.kill();});
