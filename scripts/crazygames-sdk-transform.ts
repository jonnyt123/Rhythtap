import type {Plugin} from 'vite';

const required=(source:string,before:string,after:string)=>{
 if(!source.includes(before))throw new Error('CrazyGames SDK integration marker missing: '+before);
 return source.replace(before,after);
};
export function crazygamesSdkTransform():Plugin{
 return {name:'rhythtap-crazygames-sdk',enforce:'pre',transform(source,id){
  if(!id.replaceAll('\\','/').endsWith('/src/main.tsx'))return null;
  let code="import {crazyGames} from './crazygames-sdk';\n"+source;
  code=required(code,"const [track,setTrack]=useState(0),[attempt,setAttempt]=useState(0);","const [track,setTrack]=useState(0),[attempt,setAttempt]=useState(0);\n    const [portalReady,setPortalReady]=useState(false);useEffect(()=>{let active=true;void crazyGames.init().then(()=>{if(active)setPortalReady(true)});return()=>{active=false}},[]);");
  code=required(code,"if(result)return <section","if(!portalReady)return <section className=\"screen results\"><h1>LOADING RHYTHMTAP</h1></section>;\n    if(result)return <section");
  const output=".connect(this.ctx.destination)";
  if(code.split(output).length-1!==3)throw new Error('Expected three synth output routes for master mute');
  code=code.replaceAll(output,".connect(this.portalAudioDestination())");
  code=required(code,"class SynthTransport{",`class SynthTransport{
 private portalMaster:GainNode|null=null;
 private portalMuted=false;
 setPortalMuted(muted:boolean){this.portalMuted=muted;if(this.portalMaster)this.portalMaster.gain.value=muted?0:1}
 private portalAudioDestination(){if(!this.ctx)throw new Error('Missing synth context');if(!this.portalMaster||this.portalMaster.context!==this.ctx){this.portalMaster=this.ctx.createGain();this.portalMaster.gain.value=this.portalMuted?0:1;this.portalMaster.connect(this.ctx.destination)}return this.portalMaster}
 `);
  code=required(code,"const effectiveGraphicsMode:GraphicsMode=adaptiveLow||phoneGameplay?'LOW':graphicsMode;",`useEffect(()=>crazyGames.subscribeMute(muted=>transport.current.setPortalMuted(muted)),[]);
 useEffect(()=>{if(paused&&backgroundPaused.current)return;crazyGames.setPlaying(ready&&!paused&&!failed)},[ready,paused,failed]);
 useEffect(()=>()=>crazyGames.setPlaying(false),[]);
 const effectiveGraphicsMode:GraphicsMode=adaptiveLow||phoneGameplay?'LOW':graphicsMode;`);
  return {code,map:null};
 }};
}
