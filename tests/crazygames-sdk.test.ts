import {assertEquals} from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {createPortalSdk} from '../src/crazygames-sdk-core.ts';

Deno.test('SDK initialization is idempotent and lifecycle is deduplicated',async()=>{
 let initialized=0,listener:(s:{muteAudio?:boolean})=>void=()=>{};
 const events:string[]=[],mutes:boolean[]=[];
 const bridge=createPortalSdk(async()=>({init:async()=>{initialized++},game:{settings:{muteAudio:true},gameplayStart:()=>events.push('start'),gameplayStop:()=>events.push('stop'),addSettingsChangeListener:fn=>{listener=fn}}}));
 const off=bridge.subscribeMute(value=>mutes.push(value));
 await Promise.all([bridge.init(),bridge.init()]);
 assertEquals(initialized,1);
 bridge.setPlaying(true);bridge.setPlaying(true);bridge.setPlaying(false);bridge.setPlaying(false);bridge.setPlaying(true);
 assertEquals(events,['start','stop','start']);
 listener({muteAudio:false});listener({muteAudio:false});off();listener({muteAudio:true});
 assertEquals(mutes,[false,true,false]);
});
Deno.test('SDK absence, rejection and timeout leave the offline game playable',async()=>{
 for(const load of [async()=>undefined,async()=>{throw new Error('blocked')},()=>new Promise<undefined>(()=>{})]){
  const bridge=createPortalSdk(load,20);
  await bridge.init();bridge.setPlaying(true);bridge.setPlaying(false);
  const values:boolean[]=[];const off=bridge.subscribeMute(v=>values.push(v));off();assertEquals(values,[false]);
 }
});
