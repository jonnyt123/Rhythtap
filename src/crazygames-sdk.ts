type Settings={muteAudio?:boolean};
type GameModule={
 settings?:Settings;
 gameplayStart:()=>unknown;
 gameplayStop:()=>unknown;
 addSettingsChangeListener:(listener:(settings:Settings)=>void)=>void;
};
type SDK={init:()=>Promise<unknown>;game:GameModule};
type HostWindow=Window & {CrazyGames?:{SDK?:SDK}};
export const SDK_URL='https://sdk.crazygames.com/crazygames-sdk-v3.js';

function bounded<T>(task:Promise<T>,ms:number):Promise<T>{
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error('CrazyGames SDK initialization timed out')),ms);
  task.then(value=>{clearTimeout(timer);resolve(value)},error=>{clearTimeout(timer);reject(error)});
 });
}

export function createPortalSdk(load:()=>Promise<SDK|undefined>,timeoutMs=5000){
 let game:GameModule|undefined,playing=false,muted=false,initialization:Promise<void>|undefined;
 const listeners=new Set<(value:boolean)=>void>();
 const applySettings=(settings:Settings)=>{
  const next=settings?.muteAudio===true;
  if(next===muted)return;
  muted=next;
  for(const listener of listeners)listener(muted);
 };
 const init=()=>initialization??=(async()=>{
  try{
   const sdk=await bounded((async()=>{const value=await load();if(value)await value.init();return value})(),timeoutMs);
   if(!sdk)return;
   game=sdk.game;
   if(!game)return;
   applySettings(game.settings??{});
   game.addSettingsChangeListener(applySettings);
  }catch{game=undefined}
 })();
 const setPlaying=(value:boolean)=>{
  if(!game||value===playing)return;
  playing=value;
  try{void Promise.resolve(value?game.gameplayStart():game.gameplayStop()).catch(()=>{})}catch{}
 };
 const subscribeMute=(listener:(value:boolean)=>void)=>{
  listeners.add(listener);listener(muted);
  return ()=>{listeners.delete(listener)};
 };
 return {init,setPlaying,subscribeMute};
}

async function loadSdk():Promise<SDK|undefined>{
 const host=window as HostWindow;
 if(host.CrazyGames?.SDK)return host.CrazyGames.SDK;
 return new Promise(resolve=>{
  const script=document.createElement('script');
  script.src=SDK_URL;script.async=true;
  script.onload=()=>resolve(host.CrazyGames?.SDK);
  script.onerror=()=>resolve(undefined);
  document.head.appendChild(script);
 });
}

export const crazyGames=createPortalSdk(loadSdk);
