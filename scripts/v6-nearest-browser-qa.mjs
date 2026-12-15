import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const base=process.env.RHYTHTAP_QA_URL||'http://127.0.0.1:4173/Rhythtap/';
const origin=new URL(base).origin;
const source=await readFile('supabase/functions/_shared/fire-flames-chart-v6.ts','utf8');
const chart=JSON.parse(source.match(/\bHARD:(\[\[.*?\]\])/)[1]);
assert.equal(chart.length,1493);
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.addInitScript(()=>{
  localStorage.setItem('rhythmtap-tutorial-complete-v1','1');localStorage.setItem('rhythtap-tutorial-seen','1');
  localStorage.setItem('rhythtap-calibration-offset-v1','0');
  localStorage.setItem('rhythtap-song-economy-v1',JSON.stringify({version:1,coins:449,unlockedSongIds:['through-fire-flames'],coinMilestones:[]}));
  localStorage.setItem('ntr-high-through-fire-flames-HARD-v5','999999');
  const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__qaMedia=this;return play.call(this)};
 });
 await page.goto(base,{waitUntil:'domcontentloaded'});
 if(await page.locator('.tutorial-screen').count())await page.getByRole('button',{name:'Exit tutorial'}).click();
 await page.locator('.metal-menu-solo').click();
 const pick=page.locator('.songpick').filter({hasText:'Through the Fire and Flames'});
 await pick.click();await page.locator('.difficulty button').filter({hasText:'HARD'}).click();
 assert.match(await page.locator('.playdock-copy').innerText(),/1493 NOTES/);
 assert.match(await page.locator('.difficulty button').filter({hasText:'EASY'}).innerText(),/399 NOTES/);
 assert.match(await page.locator('.difficulty button').filter({hasText:'NORMAL'}).innerText(),/825 NOTES/);
 await page.locator('.playdock .primary').click();
 await page.getByRole('button',{name:'TAP TO START',exact:true}).tap();
 await page.waitForFunction(()=>window.__qaMedia&&!window.__qaMedia.paused&&window.__qaMedia.currentTime>.1&&!document.querySelector('.game .modal')&&!document.querySelector('.rt-preroll'),null,{timeout:25000});
 const audioDuration=await page.evaluate(()=>window.__qaMedia.duration);
 assert(audioDuration>299&&audioDuration<302,'unexpected recording duration');
 const first=chart.slice(0,29);
 const hitMetrics=[];
 for(const [time,lane] of first){
  const pad=page.locator('.game .pad').nth(lane),box=await pad.boundingBox();assert(box);
  await page.waitForFunction(t=>window.__qaMedia.currentTime*1000>=t,time-15,{timeout:5000,polling:'raf'});
  const before=await page.evaluate(()=>({t:window.__qaMedia.currentTime*1000,score:Number(document.querySelector('.gamehud .score strong').textContent.replace(/\D/g,''))}));
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
  await page.waitForFunction(s=>Number(document.querySelector('.gamehud .score strong').textContent.replace(/\D/g,''))>s,before.score,{timeout:1500});
  const after=await page.evaluate(()=>({t:window.__qaMedia.currentTime*1000,score:Number(document.querySelector('.gamehud .score strong').textContent.replace(/\D/g,''))}));
  assert.equal(after.score-before.score,1000*Math.min(4,1+Math.floor(hitMetrics.length/10)),'Opening setup must be perfect');hitMetrics.push({time,lane,dispatchClockError:before.t-time,scoreGain:after.score-before.score});
 }
 // Notes 29 and 30 are 289 ms apart in the same lane. Tap the later
 // note 90 ms early, while the preceding missed note is still eligible.
 const [older,lane]=chart[29],[target,targetLane]=chart[30];assert.equal(lane,targetLane);assert.equal(target-older,289);
 const pad=await page.locator('.game .pad').nth(lane).boundingBox();assert(pad);
 await page.waitForFunction(t=>window.__qaMedia.currentTime*1000>=t,target-90,{timeout:5000,polling:'raf'});
 const before=await page.evaluate(()=>({audio:window.__qaMedia.currentTime*1000,score:Number(document.querySelector('.gamehud .score strong').textContent.replace(/\D/g,''))}));
 assert(before.audio-older<=220&&target-before.audio>55,'fixture missed the overlapping timing window');
 await page.mouse.click(pad.x+pad.width/2,pad.y+pad.height/2);
 await page.waitForFunction(()=>!document.querySelector('.game .note[data-id="30"]')||document.querySelector('.game .note[data-id="30"]').style.display==='none');
 const selected=await page.evaluate(()=>({olderVisible:!!document.querySelector('.game .note[data-id="29"]'),score:Number(document.querySelector('.gamehud .score strong').textContent.replace(/\D/g,''))}));
 assert(selected.olderVisible,'nearest tap consumed the older note');
 await page.waitForFunction(t=>window.__qaMedia.currentTime*1000>=t,older+355,{timeout:5000,polling:'raf'});
 await page.waitForFunction(()=>document.querySelector('.feedback strong')?.textContent?.toUpperCase().includes('MISS'),null,{timeout:1000});
 const after=await page.evaluate(()=>Number(document.querySelector('.gamehud .score strong').textContent.replace(/\D/g,'')));
 assert.equal(after,before.score+700,'late prior miss must repair the provisional multiplier to server order');
 console.log('NEAREST_BROWSER_PASS',JSON.stringify({older,target,before,selected,after,legacyScorePreserved:true}));
 const legacy=await page.evaluate(()=>localStorage.getItem('ntr-high-through-fire-flames-HARD-v5'));
 assert.equal(legacy,'999999');assert.deepEqual(errors,[]);
 console.log('V6_RUNTIME_PASS',JSON.stringify({audioDuration,chartNotes:1493,played:first.length,hitMetrics,legacyHighScore:legacy}));
 await page.getByRole('button',{name:'Exit track'}).tap();
}finally{await browser.close()}
