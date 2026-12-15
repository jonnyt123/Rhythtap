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
  await page.goto(base+'?qaCanvas=1',{waitUntil:'domcontentloaded'});
  if(await page.locator('.tutorial-screen').count())await page.getByRole('button',{name:'Exit tutorial'}).click();
  await page.locator('.metal-home').waitFor();
  await page.locator('.metal-menu-charts').click();
  await page.locator('.imported-play').first().click();
  await page.locator('.game.canvas-notes .note-canvas').waitFor();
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
  const pressed=lane=>page.locator('.game .pad').nth(lane);
  const canvasPixels=lane=>page.evaluate(l=>{
   const c=document.querySelector('.note-canvas'),ctx=c.getContext('2d'),arena=c.closest('.arena'),pad=arena.querySelectorAll('.pad')[l],pr=pad.getBoundingClientRect(),cr=c.getBoundingClientRect();
   const x=Math.round((pr.left+pr.width/2-cr.left)*c.width/cr.width),y=Math.round(c.height*.89);
   const alpha=ctx.getImageData(x,0,1,c.height).data;
   let top=y;while(top>0&&alpha[(top-1)*4+3]>0)top--;
   return {headAlpha:alpha[y*4+3],tailLength:y-top,width:c.width,height:c.height,cssWidth:c.clientWidth,cssHeight:c.clientHeight};
  },lane);
  await pressed(0).waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('.game .pad')?.getAttribute('aria-pressed')==='true');
  const headScore=await score();assert(headScore>=350,'hold head was not judged');
  await clock(2.9);assert.equal(await pressed(0).getAttribute('aria-pressed'),'true');
  const middle=await canvasPixels(0);assert(middle.headAlpha>0&&middle.tailLength>50,'canvas long hold tail not painted '+JSON.stringify(middle));
  await clock(4.3);assert.equal(await pressed(0).getAttribute('aria-pressed'),'true');
  const later=await canvasPixels(0);assert(later.headAlpha>0&&later.tailLength<middle.tailLength,'canvas tail did not shrink '+JSON.stringify({middle,later}));
  await clock(5.05);await page.waitForFunction(()=>document.querySelector('.game .pad')?.getAttribute('aria-pressed')==='false');
  await page.mouse.up();const completeScore=await score();assert(completeScore>=headScore+600,'hold completion bonus not awarded');
  const pad1=await pressed(1).boundingBox();assert(pad1);await page.mouse.move(pad1.x+pad1.width/2,pad1.y+pad1.height/2);
  await clock(5.90);await page.mouse.down();await page.waitForFunction(()=>document.querySelectorAll('.game .pad')[1]?.getAttribute('aria-pressed')==='true');
  const beforeBreak=await score();await clock(6.45);await page.mouse.up();
  await page.waitForFunction(()=>document.querySelectorAll('.game .pad')[1]?.getAttribute('aria-pressed')==='false');assert.equal(await score(),beforeBreak);
  assert.equal(middle.width,middle.cssWidth);assert.equal(middle.height,middle.cssHeight);
  console.log('CANVAS_HOLD_PASS',JSON.stringify({engine,middle,later,headScore,completeScore,beforeBreak}));
  const metrics=await page.evaluate(()=>JSON.parse(document.documentElement.dataset.gamePerf||'null'));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,headScore,completeScore,beforeBreak,holdVisiblePastWindow:true,tailShrank:true,earlyBreak:true,metrics}));
  await page.getByRole('button',{name:'Exit track'}).tap();
  await page.close();
 }finally{await browser.close()}
}
