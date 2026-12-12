import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';

const base=process.env.RHYTHTAP_QA_URL||'http://127.0.0.1:4173/Rhythtap/';
const origin=new URL(base).origin;
const notes=[{id:0,time:2000,lane:0,duration:3000},{id:1,time:6000,lane:1,duration:2200},{id:2,time:9000,lane:2}];
const song={id:'tap-qa-long-hold',title:'QA Long Hold',artist:'Synthetic QA',bpm:120,color:'#00dfff',root:45,progression:[0],melody:[0],unlockLevel:1,duration:12,audioFile:'__qa/hold.wav',charts:{EASY:notes,NORMAL:notes,HARD:notes}};
// Generate deterministic PCM bytes in Node. Serve from the test origin only.
const rate=8000,samples=rate*12,wav=Buffer.alloc(44+samples*2);
wav.write('RIFF',0);wav.writeUInt32LE(36+samples*2,4);wav.write('WAVE',8);
wav.write('fmt ',12);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);
wav.write('data',36);wav.writeUInt32LE(samples*2,40);
for(let i=0;i<samples;i++)wav.writeInt16LE(Math.round(900*Math.sin(i*2*Math.PI*220/rate)),44+i*2);
await mkdir('hold-qa',{recursive:true});
for(const [engine,launcher] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await launcher.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  // Local synthetic fixture, no live user/account/analytics writes.
  await page.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.origin!==origin)return r.abort();
   if(url.pathname.endsWith('/__qa/hold.wav')){
    const range=r.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/);
    if(range){
     const start=Number(range[1]),end=Math.min(wav.length-1,range[2]?Number(range[2]):wav.length-1);
     if(start>end)return r.fulfill({status:416,headers:{'Content-Range':'bytes */'+wav.length}});
     return r.fulfill({status:206,contentType:'audio/wav',headers:{'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+wav.length,'Content-Length':String(end-start+1)},body:wav.subarray(start,end+1)});
    }
    return r.fulfill({status:200,contentType:'audio/wav',headers:{'Content-Length':String(wav.length),'Accept-Ranges':'bytes'},body:wav});
   }
   return r.continue();
  });
  await page.addInitScript(({song})=>{
   localStorage.setItem('rhythmtap-tutorial-complete-v1','1');
   localStorage.setItem('rhythtap-tutorial-seen','1');
   localStorage.setItem('rhythtap-calibration-offset-v1','0');
   localStorage.setItem('ntr-speed','1');
   localStorage.setItem('rhythtap-imported-songs',JSON.stringify([song]));
   const play=HTMLMediaElement.prototype.play;
   HTMLMediaElement.prototype.play=function(){window.__qaMedia=this;return play.call(this)};
  },{song});
  await page.goto(base,{waitUntil:'domcontentloaded'});
  if(await page.locator('.tutorial-screen').count())await page.getByRole('button',{name:'Exit tutorial'}).click();
  await page.locator('.metal-home').waitFor();
  await page.locator('.metal-menu-charts').click();
  await page.locator('.imported-play').first().click();
  await page.getByRole('button',{name:'TAP TO START',exact:true}).tap();
  await page.waitForFunction(()=>window.__qaMedia&&!window.__qaMedia.paused&&window.__qaMedia.currentTime>.1&&!document.querySelector('.game .modal')&&!document.querySelector('.rt-preroll'));
  const clock=async time=>{await page.waitForFunction(t=>window.__qaMedia?.currentTime>=t&&!window.__qaMedia.paused,time,{timeout:15000,polling:'raf'})};
  const score=async()=>Number((await page.locator('.gamehud .score strong').innerText()).replace(/\D/g,''));
  const pad0=await page.locator('.game .pad').nth(0).boundingBox();
  assert(pad0,'missing first lane receptor');
  await page.mouse.move(pad0.x+pad0.width/2,pad0.y+pad0.height/2);
  await clock(1.90);
  const diagnostic=()=>page.evaluate(()=>({audioTime:window.__qaMedia?.currentTime,notes:[...document.querySelectorAll('.game .note')].map(n=>({id:n.dataset.id,time:n.dataset.time,duration:n.dataset.duration,lane:n.dataset.lane,classes:n.className})),pads:[...document.querySelectorAll('.game .pad')].map(n=>n.getAttribute('aria-pressed')),feedback:document.querySelector('.feedback')?.textContent,score:document.querySelector('.gamehud .score')?.textContent}));
  console.log('PRE HOLD',engine,JSON.stringify(await diagnostic()));
  await page.mouse.down();
  const held=page.locator('.note.active-hold[data-id="0"]');
  try{await held.waitFor({state:'visible',timeout:1200})}catch(error){console.log('HOLD FAILURE',engine,JSON.stringify(await diagnostic()));await page.screenshot({path:'hold-qa/'+engine+'-failure.png'});throw error}
  const headScore=await score();
  assert(headScore>=350,'hold head was not judged');
  await clock(2.9);
  assert(await held.isVisible(),'held note disappeared after head left render window');
  const middle=await held.boundingBox();
  assert(middle&&middle.height>28,'long hold tail not painted');
  await page.screenshot({path:'hold-qa/'+engine+'-active-hold.png'});
  await clock(4.3);
  assert(await held.isVisible(),'active hold disappeared before tail');
  const later=await held.boundingBox();
  assert(later&&later.height<middle.height,'hold tail failed to contract');
  await clock(5.05);
  await held.waitFor({state:'hidden'});
  await page.mouse.up();
  const completeScore=await score();
  assert(completeScore>=headScore+600,'hold completion bonus not awarded');
  const pad1=await page.locator('.game .pad').nth(1).boundingBox();
  assert(pad1,'missing second lane receptor');
  await page.mouse.move(pad1.x+pad1.width/2,pad1.y+pad1.height/2);
  await clock(5.90);
  await page.mouse.down();
  const second=page.locator('.note.active-hold[data-id="1"]');
  await second.waitFor({state:'visible'});
  const beforeBreak=await score();
  await clock(6.45);
  await page.mouse.up();
  await second.waitFor({state:'hidden'});
  assert.equal(await score(),beforeBreak,'early release awarded unexpected bonus');
  await page.locator('.feedback strong.miss').waitFor({state:'visible',timeout:1000});
  const metrics=await page.evaluate(()=>JSON.parse(document.documentElement.dataset.gamePerf||'null'));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,headScore,completeScore,beforeBreak,holdVisiblePastWindow:true,tailShrank:true,earlyBreak:true,metrics}));
  await page.getByRole('button',{name:'Exit track'}).tap();
  await page.close();
 }finally{await browser.close()}
}
