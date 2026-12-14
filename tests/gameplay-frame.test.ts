import {assert,assertEquals} from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {advanceJudgement,holdBonus,notePose,type FrameScore} from '../src/gameplay-frame.ts';
Deno.test('same-frame chord and combo boundary are scored synchronously',()=>{
 let s:FrameScore={score:0,combo:0,maxCombo:0,counts:{PERFECT:0,GREAT:0,GOOD:0,MISS:0}};
 for(let i=0;i<11;i++)s=advanceJudgement(s,'PERFECT');
 assertEquals(s.score,12000);assertEquals(s.combo,11);assertEquals(s.maxCombo,11);assertEquals(holdBonus(s.combo),1200);
 s=advanceJudgement(s,'MISS');s=advanceJudgement(s,'GREAT');assertEquals(s.score,12700);assertEquals(s.combo,1);assertEquals(s.counts,{PERFECT:11,GREAT:1,GOOD:0,MISS:1});
});
Deno.test('fresh frame pose is continuous and long hold remains anchored',()=>{
 const a=notePose(1000,2000,3000,1800,600,false),b=notePose(1016,2000,3000,1800,600,false);
 assert(b.yPx>a.yPx);assert(Math.abs(notePose(2000,2000,3000,1800,600,false).yPx-534)<.001);
 const head=notePose(2200,2000,3000,1800,600,true),tail=notePose(4800,2000,3000,1800,600,true);
 assertEquals(head.yPx,tail.yPx);assert(head.tailPx>tail.tailPx);
});
Deno.test('production renderer has cached nodes and no per-frame layout read',async()=>{
 const source=await Deno.readTextFile('src/main.tsx');
 assert(source.includes("arena.getElementsByClassName('note')"));
 assert(source.includes('notePose(frameClock.current'));
 assert(source.includes('height=heightRef.current'));
 assert(!source.includes("arena.querySelectorAll<HTMLElement>('.note[data-time]')"));
 assert(source.includes('scoreRef.current=next.score'));
 assert(source.includes('onLostPointerCapture'));
});
