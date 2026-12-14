// V6 backend verified on production (migration and both JWT-protected validators).
// One explicit build flag coordinates chart selection, submissions and score keys.
const buildEnv=(import.meta as ImportMeta & {env?:Record<string,string>}).env;
export const FIRE_FLAMES_V6_ENABLED=buildEnv?.MODE!=='crazygames'&&buildEnv?.MODE!=='crazygames-sdk'&&buildEnv?.VITE_FIRE_FLAMES_CHART_V6!=='0';
export const versionForSong=(songId:string,enabled=FIRE_FLAMES_V6_ENABLED):5|6=>enabled&&songId==='through-fire-flames'?6:5;
export const scoreVersionForSong=(songId:string,difficulty:string,enabled=FIRE_FLAMES_V6_ENABLED):4|5|6=>versionForSong(songId,enabled)===6?6:difficulty==='HARD'?5:4;
export const localScoreKey=(songId:string,difficulty:string,enabled=FIRE_FLAMES_V6_ENABLED)=>'ntr-high-'+songId+'-'+difficulty+(versionForSong(songId,enabled)===6?'-v6':difficulty==='HARD'&&!songId.startsWith('tap-')?'-v5':'');
