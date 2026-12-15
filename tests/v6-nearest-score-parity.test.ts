import {assertEquals,assert} from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {nearestEligibleNote,firstEligibleNote} from '../src/lane-note-window.ts';
import {V6TapScoreLedger,orderedV6Events} from '../src/v6-tap-judgement.ts';
import {buildCanonicalChart,validateAgainstChart} from '../supabase/functions/validate-match/chart-validator.ts';
import {judgeDistance} from '../src/gameplay-timing.ts';
Deno.test('nearest preserves exact boundaries and earlier tie',()=>{
 const notes=[{id:0,time:1000},{id:1,time:1260}];const judged=new Set<number>();
 assertEquals(nearestEligibleNote(notes,1130,220,judged)?.id,0);
 assertEquals(nearestEligibleNote(notes,1170,220,judged)?.id,1);
 assertEquals(firstEligibleNote(notes,1170,220,judged)?.id,0);
 assertEquals(nearestEligibleNote(notes,1480,220,judged)?.id,1);
 assertEquals(nearestEligibleNote(notes,1481,220,judged),undefined);
});
Deno.test('actual V6 chart, 40 deterministic jitter/omission trials, exact authoritative score parity',()=>{
 const chart=buildCanonicalChart('through-fire-flames','HARD',undefined,6);
 let seed=31936;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 const lanes=[0,1,2].map(l=>chart.notes.filter(n=>n.lane===l));
 let total=0,wrong=0,legacyWrong=0;
 for(let trial=0;trial<40;trial++){
  const taps=chart.notes.flatMap(n=>rng()<.1?[]:[{note:n,t:n.time+Math.round((rng()+rng()-1)*120)}]).sort((a,b)=>a.t-b.t);
  const used=new Set<number>(),legacy=new Set<number>(),ledger=new V6TapScoreLedger(),events:{kind:string,noteId:number,lane:number,atMs:number}[]=[];
  // Resolve misses after a bounded input-delivery grace, deliberately allowing
  // hit/miss insertion in a different order than chart-time scoring.
  let cursor=0;
  for(const {note,t} of taps){
   while(cursor<chart.notes.length&&chart.notes[cursor].time+340<t){const n=chart.notes[cursor++];if(!used.has(n.id)){used.add(n.id);ledger.record(n.id,'MISS');events.push({kind:'MISS',noteId:n.id,lane:n.lane,atMs:n.time+340})}}
   const a=nearestEligibleNote(lanes[note.lane],t,220,used),b=firstEligibleNote(lanes[note.lane],t,220,legacy);
   total++;if(a?.id!==note.id)wrong++;if(b?.id!==note.id)legacyWrong++;if(b)legacy.add(b.id);
   if(a){used.add(a.id);const kind=judgeDistance(Math.abs(t-a.time));ledger.record(a.id,kind);events.push({kind,noteId:a.id,lane:a.lane,atMs:t})}
  }
  for(const n of chart.notes)if(!used.has(n.id)){ledger.record(n.id,'MISS');events.push({kind:'MISS',noteId:n.id,lane:n.lane,atMs:n.time+340})}
  const expected=validateAgainstChart(orderedV6Events(events),chart),actual=ledger.snapshot();
  assertEquals(actual.score,expected.score);assertEquals(actual.maxCombo,expected.maxCombo);assertEquals(actual.counts,{PERFECT:expected.perfect,GREAT:expected.great,GOOD:expected.good,MISS:expected.miss});
 }
 assert(total>50000);assertEquals(wrong,0);assert(legacyWrong>0);console.log('V6_NEAREST_PARITY',JSON.stringify({total,wrong,legacyWrong,trials:40}));
});
Deno.test('late note insertion repairs multiplier and duplicate cannot add score',()=>{
 const l=new V6TapScoreLedger();for(let i=1;i<=11;i++)l.record(i,'PERFECT');assertEquals(l.snapshot().score,12000);l.record(0,'MISS');const s=l.snapshot();assertEquals(s.score,12000);l.record(0,'PERFECT');assertEquals(l.snapshot(),s);
 l.reset();for(let i=0;i<=11;i++)if(i!==9)l.record(i,'PERFECT');assertEquals(l.snapshot().score,12000);l.record(9,'MISS');assertEquals(l.snapshot().score,11000);
});
