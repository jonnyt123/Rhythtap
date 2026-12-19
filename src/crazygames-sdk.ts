import {createPortalSdk,type SDK} from './crazygames-sdk-core';

type HostWindow=Window & {CrazyGames?:{SDK?:SDK}};
export const SDK_URL='https://sdk.crazygames.com/crazygames-sdk-v3.js';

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
