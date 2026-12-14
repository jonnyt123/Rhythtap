import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.RHYTHTAP_QA_URL||'http://127.0.0.1:4173/Rhythtap/';
const origin=new URL(base).origin;
const chart=[{id:0,time:1000,lane:0},{id:1,time:1400,lane:1,duration:3000}];
const song={id:'tap-alignment-qa',title:'Alignment QA',artist:'Synthetic QA',bpm:120,color:'#00dfff',root:45,progression:[0],melody:[0],unlockLevel:1,duration:6,charts:{EASY:chart,NORMAL:chart,HARD:chart}};
for(const [engine,launcher] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await launcher.launch({headless:true});
 try{for(const viewport of [{width:390,height:844},{width:844,height:390}]){
 const page=await browser.newPage({viewport,deviceScaleFactor:3,isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.addInitScript(({song})=>{localStorage.setItem('rhythmtap-tutorial-complete-v1','1');localStorage.setItem('rhythtap-tutorial-seen','1');localStorage.setItem('rhythtap-imported-songs',JSON.stringify([song]))},{song});
 await page.goto(base,{waitUntil:'domcontentloaded'});if(await page.locator('.tutorial-screen').count())await page.getByRole('button',{name:'Exit tutorial'}).click();
 await page.locator('.metal-menu-charts').click();await page.locator('.imported-play').first().click();
 await page.locator('.game .arena').waitFor();
 const result=await page.evaluate(()=>{
  const arena=document.querySelector('.game .arena'),lane=arena.querySelector('.lane'),pad=lane.querySelector('.pad'),receptor=getComputedStyle(lane,':after');
  const point=lane.getBoundingClientRect().top+parseFloat(receptor.top);
  const probe=document.createElement('div');probe.className='note';probe.style.setProperty('--note-y',arena.clientHeight*.89+'px');probe.style.setProperty('--note-scale','1');lane.append(probe);
  const center=()=>{const r=probe.getBoundingClientRect();return r.top+r.height/2};
  const after=center();probe.style.setProperty('translate','none','important');const before=center();probe.style.removeProperty('translate');
  const restored=center(),diameter=probe.getBoundingClientRect().height;probe.remove();
  const hold=document.createElement('div');hold.className='note hold active-hold';hold.style.setProperty('--note-y',arena.clientHeight*.89+'px');hold.style.height='180px';lane.append(hold);
  const pseudo=getComputedStyle(hold,':before'),holdTranslate=pseudo.translate,holdTop=pseudo.top;hold.remove();
  const pr=pad.getBoundingClientRect();
  return {beforeError:before-point,afterError:after-point,restoredError:restored-point,diameter,holdTranslate,holdTop,receptorY:point,padCenter:pr.top+pr.height/2,arenaHeight:arena.clientHeight};
 });
 assert(Math.abs(result.afterError)<4,'Tap head center must coincide with receptor: '+JSON.stringify(result));
 assert(Math.abs(result.beforeError)>15,'Uncorrected note was expected to miss receptor center');
 assert(Math.abs(result.afterError-result.restoredError)<1);
 assert(result.holdTranslate.includes('-50%'),'hold head did not receive independent translation');
 assert(Math.abs(result.padCenter-result.receptorY)<3);
 console.log('RECEPTOR_CENTER_PASS',JSON.stringify({engine,viewport,...result}));await page.close();
 }}finally{await browser.close()}
}
