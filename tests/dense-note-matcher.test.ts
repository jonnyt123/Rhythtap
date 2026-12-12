import {assert,assertEquals} from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {firstEligibleNote,visibleLaneNotes} from '../src/lane-note-window.ts';

const source=await Deno.readTextFile('src/main.tsx');
const vite=await Deno.readTextFile('vite.config.ts');
const notes=[{id:0,time:10000},{id:1,time:10125}];

Deno.test('chronological matcher blocks future-note stealing and respects inclusive boundaries',()=>{
 assertEquals(firstEligibleNote(notes,10080,220,new Set())?.id,0);
 assertEquals(firstEligibleNote(notes,10220,220,new Set())?.id,0);
 assertEquals(firstEligibleNote(notes,10221,220,new Set())?.id,1);
 assertEquals(firstEligibleNote(notes,9780,220,new Set())?.id,0);
 assertEquals(firstEligibleNote(notes,9779,220,new Set()),undefined);
 assertEquals(firstEligibleNote(notes,10080,220,new Set([0]))?.id,1);
 assertEquals(firstEligibleNote(notes,10080,220,new Set([0,1])),undefined);
});

Deno.test('actual matcher agrees with exhaustive chronological oracle over dense randomized charts',()=>{
 let seed=123456789;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(let trial=0;trial<500;trial++){
  let time=0;
  const chart=Array.from({length:100},(_,id)=>({id,time:time+=Math.floor(random()*160)}));
  const judged=new Set(chart.filter(()=>random()<.5).map(note=>note.id));
  for(let j=0;j<20;j++){
   const hitTime=Math.floor(random()*(time+500))-250;
   const expected=chart.find(n=>n.time>=hitTime-220&&n.time<=hitTime+220&&!judged.has(n.id));
   assertEquals(firstEligibleNote(chart,hitTime,220,judged),expected);
  }
 }
});

Deno.test('active long hold stays rendered outside rolling note-head window without duplication',()=>{
 const hold={id:1,time:1000,duration:2000};
 const chart=[hold,{id:2,time:2200,duration:0},{id:3,time:3200,duration:0}];
 assertEquals(visibleLaneNotes(chart,800,2400,hold).map(n=>n.id),[1,2]);
 assertEquals(visibleLaneNotes(chart,1800,3000,hold).map(n=>n.id),[1,2]);
 assertEquals(visibleLaneNotes(chart,2500,4000,hold).map(n=>n.id),[1,3]);
 assertEquals(visibleLaneNotes(chart,2500,4000).map(n=>n.id),[3]);
});

Deno.test('production uses qualified matcher and active-hold render window without changing timing',()=>{
 assert(source.includes('firstEligibleNote(laneChart,hitTime,TIMING.good,judged.current)'));
 assert(source.includes('visibleLaneNotes(laneNotes[l],now-travel*.25,now+travel*1.25,activeHolds.current.get(l))'));
 assert(source.includes('const TIMING={perfect:55,great:110,good:220}'));
 assert(!source.includes('const candidates:Note[]=[]'));
 assert(!source.includes('TIMING.perfect='));
 assert(!source.includes('TIMING.great='));
 assert(!source.includes('TIMING.good='));
 assert(!vite.includes('denseNoteMatcherTransform'));
 assert(!vite.includes('dense-note-matcher-transform'));
 assert(!source.includes('tapDebugJudgementTransform'));
});
