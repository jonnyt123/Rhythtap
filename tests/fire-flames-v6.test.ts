import {assert,assertEquals,assertThrows} from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {makeFireFlamesChart,FIRE_FLAMES_AUDIO_SHA256,FIRE_FLAMES_DURATION_MS} from '../supabase/functions/_shared/fire-flames-chart-v6.ts';
import {buildCanonicalChart,normalizeChartVersion,validateAgainstChart} from '../supabase/functions/validate-match/chart-validator.ts';
import {buildCanonicalChart as legacy} from '../supabase/functions/validate-match/validator-v5.ts';
const limits={EASY:{gap:330,cap:3,count:399},NORMAL:{gap:185,cap:4,count:825},HARD:{gap:125,cap:6,count:1493}} as const;
Deno.test('V6 uses exact verified audio and retains V5 compatibility',async()=>{
 const audio=await Deno.readFile('public/audio/through-fire-flames.mp3');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',audio))).map(b=>b.toString(16).padStart(2,'0')).join('');
 assertEquals(digest,FIRE_FLAMES_AUDIO_SHA256);
 assertEquals(normalizeChartVersion(6),6);assertEquals(normalizeChartVersion(undefined),3);
 for(const d of ['EASY','NORMAL','HARD'] as const)assertEquals(buildCanonicalChart('through-fire-flames',d,undefined,5),legacy('through-fire-flames',d));
 assertThrows(()=>buildCanonicalChart('crazy-train','HARD',undefined,6));
});
Deno.test('V6 chart geometry, density, versioned server parity and scoring',()=>{
 for(const difficulty of ['EASY','NORMAL','HARD'] as const){
  const chart=buildCanonicalChart('through-fire-flames',difficulty,undefined,6),notes=makeFireFlamesChart(difficulty),limit=limits[difficulty];
  assertEquals(chart.notes,notes);assertEquals(notes.length,limit.count);
  const last=[-Infinity,-Infinity,-Infinity];let left=0;
  for(let i=0;i<notes.length;i++){
   const n=notes[i];assertEquals(n.id,i);assert(n.time>=100&&n.time<FIRE_FLAMES_DURATION_MS);assert(n.lane>=0&&n.lane<3);assert(n.time-last[n.lane]>=260);last[n.lane]=n.time;
   if(i)assert(n.time-notes[i-1].time>=limit.gap);
   while(notes[left].time<=n.time-1000)left++;
   assert(i-left+1<=limit.cap);
  }
  const events=notes.map(n=>({kind:'PERFECT',noteId:n.id,lane:n.lane,atMs:n.time}));
  const result=validateAgainstChart(events,chart);
  assertEquals(result.perfect,notes.length);assertEquals(result.miss,0);assertEquals(result.accuracy,100);assertEquals(result.maxCombo,notes.length);
 }
});

Deno.test('migration keeps old scores and uses a distinct V6 row at every difficulty',async()=>{
 const sql=await Deno.readTextFile('supabase/migrations/20261212121000_fire_flames_chart_v6.sql');
 assert(sql.includes("chart_version=6 and song_id='through-fire-flames'"));
 assert(sql.includes("when p_chart_version=6 or p_difficulty='HARD'"));
 assert(sql.includes("when validated.validation_version=6 or validated.difficulty='HARD'"));
 assert(sql.includes('on conflict (user_id, song_id, difficulty, chart_version)'));
 assert(sql.includes('source_run_id, miss_hits, bonus_eligible'));
 assert(sql.includes('p_run_id, p_miss_hits, true'));
 assert(!/\b(delete\s+from|truncate\s+table|drop\s+table|update\s+public\.player_song_scores)\b/i.test(sql));
});

import {versionForSong,scoreVersionForSong,localScoreKey} from '../src/chart-version.ts';
Deno.test('V6 rollout is song-specific and preserves legacy local and cloud scores',()=>{
 for(const d of ['EASY','NORMAL','HARD']){
  assertEquals(versionForSong('through-fire-flames',false),5);
  assertEquals(versionForSong('through-fire-flames',true),6);
  assertEquals(versionForSong('crazy-train',true),5);
  assertEquals(scoreVersionForSong('through-fire-flames',d,true),6);
  assertEquals(scoreVersionForSong('through-fire-flames',d,false),d==='HARD'?5:4);
  assertEquals(localScoreKey('through-fire-flames',d,true),'ntr-high-through-fire-flames-'+d+'-v6');
  assertEquals(localScoreKey('through-fire-flames',d,false),'ntr-high-through-fire-flames-'+d+(d==='HARD'?'-v5':''));
  assertEquals(localScoreKey('tap-custom',d,true),'ntr-high-tap-custom-'+d);
 }
});
