// Pure frame geometry and immediate scoring, shared by event handlers and regression tests.
export type FrameJudge='PERFECT'|'GREAT'|'GOOD'|'MISS';
export type FrameScore={score:number,combo:number,maxCombo:number,counts:Record<FrameJudge,number>};
export const multiplier=(combo:number)=>Math.min(4,1+Math.floor(combo/10));
export const holdBonus=(combo:number)=>600*multiplier(combo);
export function advanceJudgement(state:FrameScore,judge:FrameJudge):FrameScore{
 const counts={...state.counts,[judge]:state.counts[judge]+1};
 if(judge==='MISS')return{...state,combo:0,counts};
 const combo=state.combo+1,base={PERFECT:1000,GREAT:700,GOOD:350}[judge];
 return{score:state.score+base*multiplier(state.combo),combo,maxCombo:Math.max(state.maxCombo,combo),counts};
}
export function notePose(time:number,noteTime:number,duration:number,travel:number,height:number,active:boolean){
 const progress=active?1:(time-noteTime+travel)/travel;
 return{yPx:progress*.89*height,scale:.92+Math.max(0,Math.min(1,progress))*.2,tailPx:duration?Math.max(28,(noteTime+duration-time)/travel*70):0};
}
