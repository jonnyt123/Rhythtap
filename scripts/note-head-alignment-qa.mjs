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
  // Materialize the actual computed pseudo-element in its own containing block.
  // This includes the ancestor's projection, borders, transform and transform origin.
  function pseudoBox(parent,style){
   const node=document.createElement('span');
   for(const key of ['position','left','right','top','bottom','width','height','boxSizing','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','borderStyle','transform','transformOrigin','translate','scale','rotate'])node.style[key]=style[key];
   node.style.visibility='hidden';node.style.pointerEvents='none';parent.append(node);
   const r=node.getBoundingClientRect();node.remove();return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height};
  }
  const receptorBox=pseudoBox(lane,receptor);
  const probe=document.createElement('div');probe.className='note';probe.style.setProperty('--note-y',arena.clientHeight*.89+'px');probe.style.setProperty('--note-scale','1');lane.append(probe);
  const center=()=>{const r=probe.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}};
  const after=center();probe.style.setProperty('transform','translate3d(-50%,var(--note-y),0) scale(1) perspective(220px) rotateX(-10deg)','important');const before=center();probe.style.removeProperty('transform');
  const restored=center(),diameter=probe.getBoundingClientRect().height;probe.remove();
  const hold=document.createElement('div');hold.className='note hold active-hold';hold.style.setProperty('--note-y',arena.clientHeight*.89+'px');hold.style.setProperty('--note-scale','1');hold.style.height='180px';lane.append(hold);
  const holdBox=pseudoBox(hold,getComputedStyle(hold,':before'));hold.remove();
  const pr=pad.getBoundingClientRect(),padCenter=pr.top+pr.height/2;
  return {beforeError:before.y-receptorBox.y,afterError:after.y-receptorBox.y,restoredError:restored.y-receptorBox.y,horizontalError:after.x-receptorBox.x,holdError:holdBox.y-receptorBox.y,diameter,receptorY:receptorBox.y,padCenter,padContainsReceptor:receptorBox.y>=pr.top&&receptorBox.y<=pr.bottom&&receptorBox.x>=pr.left&&receptorBox.x<=pr.right,arenaHeight:arena.clientHeight};
 });
 assert(Math.abs(result.afterError)<4,'Tap head center must coincide with receptor: '+JSON.stringify(result));
 assert(Math.abs(result.beforeError)>15,'Uncorrected note was expected to miss receptor center');
 assert(Math.abs(result.afterError-result.restoredError)<1);
 assert(Math.abs(result.holdError)<4,'Hold head center must coincide with receptor: '+JSON.stringify(result));
 assert(Math.abs(result.horizontalError)<4);
 assert(result.padContainsReceptor,'receptor must remain inside the physical touch target');
 console.log('RECEPTOR_CENTER_PASS',JSON.stringify({engine,viewport,...result}));await page.close();
 }}finally{await browser.close()}
}
