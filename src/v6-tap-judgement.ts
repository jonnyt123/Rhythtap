import {advanceJudgement,type FrameJudge,type FrameScore} from './gameplay-frame.ts';
// Experimental, opt-in until the actual production browser and server parity gates pass.
export const nearestV6Enabled=()=>(import.meta as ImportMeta & {env?:Record<string,string>}).env?.VITE_V6_NEAREST_TAP==='1';
export const orderedV6Events=<T extends {atMs:number}>(events:readonly T[]):T[]=>[...events].sort((a,b)=>a.atMs-b.atMs);
const empty=():FrameScore=>({score:0,combo:0,maxCombo:0,counts:{PERFECT:0,GREAT:0,GOOD:0,MISS:0}});
// V6 tap-only chart IDs are assigned in strict chart-time order. The authoritative
// validator scores in chart order, not dispatch order. Fast append is O(1); a rare
// out-of-order late hit/miss replays the small, bounded set of resolved outcomes.
export class V6TapScoreLedger{
 private outcomes=new Map<number,FrameJudge>();
 private last=-1;
 private state=empty();
 reset(){this.outcomes.clear();this.last=-1;this.state=empty()}
 snapshot(){return this.state}
 record(id:number,judge:FrameJudge){
  if(this.outcomes.has(id))return this.state;
  this.outcomes.set(id,judge);
  if(id>this.last){this.last=id;this.state=advanceJudgement(this.state,judge)}
  else{this.state=empty();for(const [,kind] of [...this.outcomes].sort(([a],[b])=>a-b))this.state=advanceJudgement(this.state,kind)}
  return this.state;
 }
}
