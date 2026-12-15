import {notePose} from './gameplay-frame';
type Note={id:number,time:number,lane:number,duration?:number};
type Theme='ORB'|'DIAMOND'|'HEX';
const COLORS=['#29f2ff','#b650ff','#ff3dad'];
export const canvasBackingSize=(width:number,height:number,dpr:number)=>{const scale=Math.max(1,Math.min(1,Number.isFinite(dpr)?dpr:1));return{width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale)),scale}};
export function canvasNotesRequested(){
 const env=(import.meta as ImportMeta & {env?:Record<string,string>}).env;
 if(env?.VITE_MOBILE_CANVAS==='1')return true;
 return env?.VITE_MOBILE_CANVAS_QA==='1'&&new URLSearchParams(location.search).get('qaCanvas')==='1';
}
const lower=(notes:readonly Note[],time:number)=>{let lo=0,hi=notes.length;while(lo<hi){const m=(lo+hi)>>>1;if(notes[m].time<time)lo=m+1;else hi=m}return lo};
export class CanvasNoteRenderer{
 private width=0;private height=0;private colors=[...COLORS];private centers:number[]=[];private sprites=new Map<string,HTMLCanvasElement>();
 private constructor(private canvas:HTMLCanvasElement,private ctx:CanvasRenderingContext2D){}
 static create(canvas:HTMLCanvasElement){const ctx=canvas.getContext('2d',{alpha:true});return ctx?new CanvasNoteRenderer(canvas,ctx):null}
 resize(width:number,height:number,dpr:number,colors:readonly string[]=COLORS,centers:readonly number[]=[]){
  if(width<=0||height<=0)return;
  const backing=canvasBackingSize(width,height,dpr);
  if(this.canvas.width!==backing.width||this.canvas.height!==backing.height){this.canvas.width=backing.width;this.canvas.height=backing.height}
  this.width=width;this.height=height;this.colors=[...colors];this.centers=[...centers];this.ctx.setTransform(backing.width/width,0,0,backing.height/height,0,0);
 }
 private sprite(lane:number,theme:Theme){
  const key=lane+':'+theme+':'+this.colors[lane];let image=this.sprites.get(key);if(image)return image;
  image=document.createElement('canvas');image.width=image.height=112;const ctx=image.getContext('2d')!;
  const color=this.colors[lane]||COLORS[lane],g=ctx.createRadialGradient(37,32,2,56,56,52);
  g.addColorStop(0,'#ffffff');g.addColorStop(.22,'#e7edf4');g.addColorStop(.48,color);g.addColorStop(1,'#16141d');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(56,56,51,0,Math.PI*2);ctx.fill();ctx.lineWidth=4;ctx.strokeStyle='#e3ddd3';ctx.stroke();
  if(theme!=='ORB'){ctx.strokeStyle=color;ctx.lineWidth=5;ctx.beginPath();ctx.arc(56,56,39,0,Math.PI*2);ctx.stroke();if(theme==='HEX'){ctx.strokeStyle='#ffffff99';ctx.lineWidth=2;ctx.beginPath();ctx.arc(56,56,32,0,Math.PI*2);ctx.stroke()}}
  this.sprites.set(key,image);return image;
 }
 draw(lanes:readonly Note[][],holds:ReadonlyMap<number,Note>,judged:ReadonlySet<number>,time:number,travel:number,theme:Theme){
  if(!this.width||!this.height)return;
  const ctx=this.ctx;ctx.clearRect(0,0,this.width,this.height);
  const laneWidth=this.width/lanes.length,diameter=Math.max(58,Math.min(66,laneWidth*.62));
  for(let lane=0;lane<lanes.length;lane++){
   const notes=lanes[lane],active=holds.get(lane),x=this.centers[lane]??(lane+.5)*laneWidth,sprite=this.sprite(lane,theme);
   const draw=(note:Note,isActive:boolean)=>{
    const p=notePose(time,note.time,note.duration||0,travel,this.height,isActive),size=diameter*p.scale,y=p.yPx;
    if(y+size<0||y-size>this.height)return;
    if(note.duration){const tail=Math.max(0,p.tailPx);ctx.fillStyle=this.colors[lane]||COLORS[lane];ctx.globalAlpha=.4;ctx.fillRect(x-size*.19,y-tail,size*.38,tail);ctx.globalAlpha=1;ctx.fillRect(x-1,y-tail,2,tail)}
    ctx.drawImage(sprite,x-size/2,y-size/2,size,size);
   };
   for(let i=lower(notes,time-travel*.25);i<notes.length&&notes[i].time<time+travel*1.25;i++){
    const note=notes[i];if(note.id===active?.id||judged.has(note.id))continue;draw(note,false);
   }
   if(active)draw(active,true);
  }
 }
}
