import {webkit,chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.RHYTHTAP_QA_URL||'http://127.0.0.1:4173/Rhythtap/';
const origin=new URL(base).origin;
const notes=Array.from({length:90},(_,id)=>({id,time:2200+id*170,lane:id%3}));
const song={id:'tap-dense-qa',title:'Dense QA',artist:'Synthetic QA',bpm:176,color:'#00dfff',root:45,progression:[0],melody:[0],unlockLevel:1,duration:21,audioFile:'__qa/dense.wav',charts:{EASY:notes,NORMAL:notes,HARD:notes}};
const rate=8000,n=rate*21,wav=Buffer.alloc(44+n*2);
wav.write('RIFF',0);wav.writeUInt32LE(36+n*2,4);wav.write('WAVE',8);wav.write('fmt ',12);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*2,40);
for(let i=0;i<n;i++)wav.writeInt16LE(Math.round(500*Math.sin(i*2*Math.PI*220/rate)),44+i*2);
const percentile=(a,p)=>{const sorted=[...a].sort((x,y)=>x-y);return sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))]??null};
const results=[];
for(const [engine,launcher,arms] of [['webkit',webkit,['A1','B','A2']],['chromium',chromium,['A1','B','A2']]]){
 const browser=await launcher.launch({headless:true});
 try{for(const arm of arms){
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(!u.pathname.endsWith('/__qa/dense.wav'))return r.continue();const m=r.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/);if(m){const start=+m[1],end=Math.min(wav.length-1,m[2]?+m[2]:wav.length-1);return r.fulfill({status:206,contentType:'audio/wav',headers:{'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+wav.length,'Content-Length':String(end-start+1)},body:wav.subarray(start,end+1)})}return r.fulfill({status:200,contentType:'audio/wav',headers:{'Content-Length':String(wav.length),'Accept-Ranges':'bytes'},body:wav})});
 await page.addInitScript(({song})=>{localStorage.setItem('rhythmtap-tutorial-complete-v1','1');localStorage.setItem('rhythtap-tutorial-seen','1');localStorage.setItem('rhythtap-calibration-offset-v1','0');localStorage.setItem('ntr-speed','1');localStorage.setItem('rhythtap-imported-songs',JSON.stringify([song]));const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__qaMedia=this;return play.call(this)}},{song});
 await page.goto(base+(arm==='B'?'?qaCanvas=1':''),{waitUntil:'domcontentloaded'});if(await page.locator('.tutorial-screen').count())await page.getByRole('button',{name:'Exit tutorial'}).click();
 await page.locator('.metal-home').waitFor();await page.locator('.metal-menu-charts').click();await page.locator('.imported-play').first().click();
 // Apply identical candidate bytes only in the B arm. The deployed JS is identical.
 await page.waitForFunction(expected=>document.querySelector('.game')?.classList.contains('canvas-notes')===expected,arm==='B');
 await page.getByRole('button',{name:'TAP TO START',exact:true}).tap();
 await page.waitForFunction(()=>window.__qaMedia&&!window.__qaMedia.paused&&window.__qaMedia.currentTime>.1&&!document.querySelector('.game .modal')&&!document.querySelector('.rt-preroll'));
 const facts=await page.evaluate(async notes=>{
  const pads=[...document.querySelectorAll('.game .pad')],scoreNode=document.querySelector('.gamehud .score strong');
  const game=document.querySelector('.game'),arena=document.querySelector('.game .arena');
  if(!game.classList.contains('graphics-low'))throw Error('Expected mobile low graphics mode');
  const bounds=pads.map(p=>{const r=p.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;for(const dy of [-25,0,25])if(!p.contains(document.elementFromPoint(x,y+dy)))throw Error('lane hit target blocked');return [r.x,r.y,r.width,r.height]});
  let index=0,previous=0,frames=[],events=[],pending=[],samples=0;
  const score=()=>Number(scoreNode.textContent.replace(/\D/g,''));
  const observer=new MutationObserver(()=>{const value=score(),stamp=performance.now();for(const event of pending){if(event.before<value&&event.latency===undefined)event.latency=stamp-event.dispatched}pending=pending.filter(e=>e.latency===undefined)});
  observer.observe(scoreNode,{childList:true,characterData:true,subtree:true});
  const initial=performance.now();
  await new Promise((resolve,reject)=>{
   const frame=stamp=>{
    try{
     const audio=window.__qaMedia.currentTime*1000;
     if(audio>=1900&&audio<=notes.at(-1).time+300){if(previous)frames.push(stamp-previous);previous=stamp}
     else previous=0;
     while(index<notes.length&&audio>=notes[index].time){
      const note=notes[index++],pad=pads[note.lane],before=score(),dispatched=performance.now(),event={id:note.id,before,dispatched,clockError:audio-note.time};
      pending.push(event);events.push(event);
      pad.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:17,pointerType:'touch',isPrimary:true,buttons:1}));
      pad.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,cancelable:true,pointerId:17,pointerType:'touch',isPrimary:true,buttons:0}));
      event.handlerMs=performance.now()-dispatched;
     }
     if(index===notes.length&&audio>=notes.at(-1).time+300){resolve();return}
     if(performance.now()-initial>45000)throw Error('Dense benchmark timeout');
     requestAnimationFrame(frame);
    }catch(e){reject(e)}
   };requestAnimationFrame(frame);
  });
  observer.disconnect();
  return{frames,events,score:score(),bounds,arena:[arena.clientWidth,arena.clientHeight],dpr:devicePixelRatio,mode:game.className,notes:notes.length,canvas:(()=>{const c=document.querySelector('.note-canvas');return c?[c.width,c.height,c.clientWidth,c.clientHeight]:null})()};
 },notes);
 const response=facts.events.filter(e=>Number.isFinite(e.latency));
 const row={engine,arm,notes:facts.notes,score:facts.score,scoredDispatches:response.length,frameCount:facts.frames.length,fps:1000*facts.frames.length/facts.frames.reduce((a,b)=>a+b,0),p95FrameMs:percentile(facts.frames,.95),longFrames:facts.frames.filter(x=>x>24).length,over50:facts.frames.filter(x=>x>50).length,p95InputToScoreMutationMs:percentile(response.map(e=>e.latency),.95),p95HandlerMs:percentile(facts.events.map(e=>e.handlerMs),.95),p95DispatchLatenessMs:percentile(facts.events.map(e=>e.clockError),.95),bounds:facts.bounds,arena:facts.arena,dpr:facts.dpr,canvas:facts.canvas};
 if(arm==='B'){assert(facts.canvas);assert(facts.canvas[0]<=Math.ceil(facts.arena[0]*1.5));assert(facts.canvas[1]<=Math.ceil(facts.arena[1]*1.5));assert.equal(facts.canvas[2],facts.arena[0]);assert.equal(facts.canvas[3],facts.arena[1])}else assert.equal(facts.canvas,null);
 assert.equal(facts.events.length,notes.length);assert.equal(response.length,notes.length);assert.deepEqual(errors,[]);assert(row.score>0&&row.frameCount>0);results.push(row);console.log('DENSE_QA',JSON.stringify(row));
 await page.close();
 }}finally{await browser.close()}
}
for(const engine of ['webkit','chromium']){
 const rows=results.filter(r=>r.engine===engine),[a,b,c]=rows;
 assert.deepEqual(b.bounds,a.bounds);assert.deepEqual(c.bounds,a.bounds);assert.deepEqual(b.arena,a.arena);assert.equal(a.dpr,b.dpr);
 const baseline=(a.p95FrameMs+c.p95FrameMs)/2; if(engine==='webkit'){assert(b.p95FrameMs<baseline*.85,'candidate must reduce WebKit p95 by at least 15%');assert(b.fps>(a.fps+c.fps)/2*1.15,'candidate must improve WebKit FPS by at least 15%')}else{assert(b.fps>55,'Chromium regression');assert(b.p95FrameMs<=Math.max(a.p95FrameMs,c.p95FrameMs)+2,'Chromium p95 regression')}
 console.log('DENSE_COMPARISON',JSON.stringify({engine,baselineP95:baseline,candidateP95:b.p95FrameMs,baselineFPS:(a.fps+c.fps)/2,candidateFPS:b.fps,baselineResponses:(a.scoredDispatches+c.scoredDispatches)/2,candidateResponses:b.scoredDispatches,baselineInputP95:(a.p95InputToScoreMutationMs+c.p95InputToScoreMutationMs)/2,candidateInputP95:b.p95InputToScoreMutationMs}));
}
