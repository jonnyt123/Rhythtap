import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:4173';
const sdkUrl='https://sdk.crazygames.com/crazygames-sdk-v3.js';
for(const [engine,launcher] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await launcher.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(15000);
  const errors=[],unexpected=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{
   const connect=AudioNode.prototype.connect;
   AudioNode.prototype.connect=function(target,...args){
    if(this instanceof GainNode&&target instanceof AudioDestinationNode)window.__portalMaster=this;
    return connect.call(this,target,...args);
   };
  });
  await page.route('**/*',r=>{
   const url=r.request().url();
   if(url===sdkUrl)return r.fulfill({contentType:'application/javascript',body:`
    window.__cgEvents=[];let listener;
    window.__cgMute=value=>listener({muteAudio:value});
    window.CrazyGames={SDK:{init:async()=>{window.__cgEvents.push('init')},game:{
     settings:{muteAudio:true},gameplayStart:()=>window.__cgEvents.push('start'),gameplayStop:()=>window.__cgEvents.push('stop'),
     addSettingsChangeListener:fn=>{listener=fn}
    }}};
   `});
   if(new URL(url).origin===origin)return r.continue();
   unexpected.push(url);return r.abort();
  });
  await page.goto(origin);
  await page.getByRole('button',{name:'TAP TO START',exact:true}).tap();
  await page.waitForFunction(()=>window.__cgEvents?.includes('start'));
  await page.waitForFunction(()=>window.__portalMaster?.gain.value===0);
  await page.evaluate(()=>window.__cgMute(false));
  await page.waitForFunction(()=>window.__portalMaster?.gain.value===1);
  await page.getByRole('button',{name:'Pause track'}).tap();
  await page.waitForFunction(()=>window.__cgEvents.join(',')==='init,start,stop');
  await page.getByRole('button',{name:'RESUME',exact:true}).tap();
  await page.waitForFunction(()=>window.__cgEvents.join(',')==='init,start,stop,start');
  await page.getByRole('button',{name:'Exit track'}).tap();
  await page.getByRole('heading',{name:'Afterglow Circuit',exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__cgEvents),['init','start','stop','start','stop']);
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,sdkMock:true,lifecycle:true,mute:true,originalIsolation:true}));
  await page.close();
  const offline=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await offline.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await offline.goto(origin);
  await offline.getByRole('button',{name:'TAP TO START',exact:true}).tap();
  await offline.waitForFunction(()=>!document.querySelector('.game .modal')&&!document.querySelector('.rt-preroll')&&document.querySelector('.note'));
  console.log(JSON.stringify({engine,sdkUnavailableFallback:true}));
  await offline.close();
 }finally{await browser.close()}
}
