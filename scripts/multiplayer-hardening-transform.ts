import type {Plugin} from 'vite';

const replaceRequired=(source:string,label:string,before:string,after:string)=>{
 if(!source.includes(before))throw new Error(`[multiplayer-hardening] Unable to patch ${label}; transformed layout changed.`);
 return source.replace(before,after);
};

const patchMain=(source:string)=>{
 let code=source;
 code=replaceRequired(code,'disable solo failure in battle',
  " const adjustEnergy=(delta:number)=>{const applied=delta<0&&inFailGrace()?0:delta,next=Math.max(0,Math.min(100,energyRef.current+applied));energyRef.current=next;if(next<=0)failedRef.current=true;setEnergy(next);return next};",
  " const adjustEnergy=(delta:number)=>{if(multiplayerSession.enabled){energyRef.current=100;if(energy!==100)setEnergy(100);return 100}const applied=delta<0&&inFailGrace()?0:delta,next=Math.max(0,Math.min(100,energyRef.current+applied));energyRef.current=next;if(next<=0)failedRef.current=true;setEnergy(next);return next};");
 code=replaceRequired(code,'hide solo performance meter in battle',
  "  <GameplayMeters energy={energy} pulse={pulse}/>\n  <MultiplayerHud session={multiplayerSession} localScore={score}/>",
  "  {!multiplayerSession.enabled&&<GameplayMeters energy={energy} pulse={pulse}/>}\n  <MultiplayerHud session={multiplayerSession} localScore={score}/>");
 code=replaceRequired(code,'background recovery cannot fail battle',
  "if(skipped){if(nearestV6){const next=v6Ledger.current.snapshot();scoreRef.current=next.score;comboRef.current=next.combo;maxRef.current=next.maxCombo;countsRef.current=next.counts;setScore(next.score);setMaxCombo(next.maxCombo)}else{countsRef.current={...countsRef.current,MISS:countsRef.current.MISS+skipped};comboRef.current=0;}energyRef.current=Math.max(0,energyRef.current-Math.min(40,skipped*8));setCounts(countsRef.current);setCombo(comboRef.current);setEnergy(energyRef.current)}nowRef.current=target;",
  "if(skipped){if(nearestV6){const next=v6Ledger.current.snapshot();scoreRef.current=next.score;comboRef.current=next.combo;maxRef.current=next.maxCombo;countsRef.current=next.counts;setScore(next.score);setMaxCombo(next.maxCombo)}else{countsRef.current={...countsRef.current,MISS:countsRef.current.MISS+skipped};comboRef.current=0;}setCounts(countsRef.current);setCombo(comboRef.current)}nowRef.current=target;");
 return code;
};

const patchLobby=(source:string)=>{
 let code=source;
 code=replaceRequired(code,'start lock ref',
  "matchTokensRef=useRef(new Map<string,string>()),quickChannelRef=useRef<RealtimeChannel|null>(null),quickMatchedRef=useRef(false);",
  "matchTokensRef=useRef(new Map<string,string>()),quickChannelRef=useRef<RealtimeChannel|null>(null),quickMatchedRef=useRef(false),startingMatchRef=useRef(false);");
 code=replaceRequired(code,'deduplicate presence',
  "const list=flattenPresence(channel.presenceState()).sort((a,b)=>Number(Boolean(b.isHost))-Number(Boolean(a.isHost))||(a.joinedAt??0)-(b.joinedAt??0));setPlayers(list);",
  "const presence=flattenPresence(channel.presenceState()),unique=new Map<string,any>();for(const player of presence){const key=String(player?.playerId||'');if(!key)continue;const previous=unique.get(key);if(!previous||Number(player?.joinedAt||0)>=Number(previous?.joinedAt||0))unique.set(key,player)}const list=Array.from(unique.values()).sort((a,b)=>Number(Boolean(b.isHost))-Number(Boolean(a.isHost))||(a.joinedAt??0)-(b.joinedAt??0));setPlayers(list);");
 code=replaceRequired(code,'single-flight battle start',
  " const startMatch=async()=>{const channel=channelRef.current;if(!channel||!isHost||!bothReady||!selectedSong)return;const matchId=makeUuid();setMessage('REGISTERING VERIFIED MATCH…');try{const registration=await registerMatchParticipant({matchId,roomCode,playerId:idRef.current,displayName:(name.trim()||'PLAYER').slice(0,18),isHost:true,songId:selectedSong.id,difficulty});matchTokensRef.current.set(matchId,registration.submissionToken);setMessage('MATCH VERIFIED · STARTING…');void channel.send({type:'broadcast',event:'start',payload:{songId:selectedSong.id,difficulty,hostStartAt:registration.hostStartAt,matchId}})}catch(error){setMessage(error instanceof Error?error.message:'Unable to create verified match')}};",
  " const startMatch=async()=>{const channel=channelRef.current;if(!channel||!isHost||!bothReady||!selectedSong||startingMatchRef.current)return;startingMatchRef.current=true;const matchId=makeUuid();setMessage('REGISTERING VERIFIED MATCH…');try{const registration=await registerMatchParticipant({matchId,roomCode,playerId:idRef.current,displayName:(name.trim()||'PLAYER').slice(0,18),isHost:true,songId:selectedSong.id,difficulty});matchTokensRef.current.set(matchId,registration.submissionToken);setMessage('MATCH VERIFIED · STARTING…');void channel.send({type:'broadcast',event:'start',payload:{songId:selectedSong.id,difficulty,hostStartAt:registration.hostStartAt,matchId}})}catch(error){setMessage(error instanceof Error?error.message:'Unable to create verified match')}finally{startingMatchRef.current=false}};");
 return code;
};

const patchSession=(source:string)=>{
 let code=source;
 code=replaceRequired(code,'rematch readiness ref',
  "latestProgress=useRef<Omit<MultiplayerProgress,'playerId'|'name'>>({score:0,combo:0,accuracy:0}),clockOffsetRef=useRef(launch?.clockOffsetMs??0)",
  "latestProgress=useRef<Omit<MultiplayerProgress,'playerId'|'name'>>({score:0,combo:0,accuracy:0}),localRematchRef=useRef(false),clockOffsetRef=useRef(launch?.clockOffsetMs??0)");
 code=replaceRequired(code,'reset rematch readiness ref',
  "setVerifiedLocal(null);setLocalRematch(false);setOpponentRematch(false);rematchStarted.current=false;",
  "setVerifiedLocal(null);localRematchRef.current=false;setLocalRematch(false);setOpponentRematch(false);rematchStarted.current=false;");
 code=replaceRequired(code,'sync rematch readiness',
  "payload:{...latestProgress.current,matchId:active.matchId,playerId:active.playerId,name:active.displayName,backgrounded:document.hidden}",
  "payload:{...latestProgress.current,matchId:active.matchId,playerId:active.playerId,name:active.displayName,backgrounded:document.hidden,rematchReady:localRematchRef.current}");
 code=replaceRequired(code,'restore opponent rematch readiness',
  "setOpponentBackgrounded(Boolean(payload.backgrounded))});",
  "setOpponentBackgrounded(Boolean(payload.backgrounded));setOpponentRematch(Boolean(payload.rematchReady))});");
 code=replaceRequired(code,'cache finished final state',
  "latestProgress.current=progress;void channel.send({type:'broadcast',event,payload:{...progress,matchId:targetMatch,playerId:current.playerId,name:current.displayName,finished:event==='final'}})",
  "latestProgress.current={...progress,finished:event==='final'};void channel.send({type:'broadcast',event,payload:{...progress,matchId:targetMatch,playerId:current.playerId,name:current.displayName,finished:event==='final'}})");
 code=replaceRequired(code,'persist local rematch readiness',
  "setLocalRematch(true);void channel.send({type:'broadcast',event:'rematch-ready',payload:{playerId:current.playerId,matchId:current.matchId}})",
  "localRematchRef.current=true;setLocalRematch(true);void channel.send({type:'broadcast',event:'rematch-ready',payload:{playerId:current.playerId,matchId:current.matchId}})");
 return code;
};

export function multiplayerHardeningTransform():Plugin{
 return {name:'rhythtap-multiplayer-hardening-transform',enforce:'pre',transform(source,id){
  const normalized=id.replaceAll('\\','/');
  if(normalized.endsWith('/src/main.tsx'))return{code:patchMain(source),map:null};
  if(normalized.endsWith('/src/multiplayer-lobby.tsx'))return{code:patchLobby(source),map:null};
  if(normalized.endsWith('/src/multiplayer-session.ts'))return{code:patchSession(source),map:null};
  return null;
 }};
}
